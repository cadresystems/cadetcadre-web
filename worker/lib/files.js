// File storage in Cloudflare R2 (binding FILES, bucket cadetcadre-files).
// Replaces Firebase Storage and Cloudinary.
//
// Objects are stored at <school_id>/<path>, where <path> is what the page asked
// for with a random file name (form-submissions/<event>/<uuid>.jpg). Pages keep
// the returned <path> as the "storagePath", and the Worker adds the school prefix from the signed-in account, so a school can never write or
// delete another school's files.
//
// File URLs are /files/<school_id>/<path>?t=<signature>. Folders that were
// public in Firebase (documents, media) can be read without the signature;
// the rest need it, which works like a Firebase download token: whoever has
// the URL the app stored can open the file.

import { hmacHex, safeEqual } from './tokens.js';
import { appUrl } from './http.js';
import { cleanImage } from './cleanImage.js';

const MB = 1024 * 1024;
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = ['application/pdf'];
const PPT = [
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
];

// Upload and delete rules per top-level folder, carried over from
// storage.rules and api/cloudinary-sign.js.
//   minLevel        upload needs this role level (approved accounts only)
//   pdfMinLevel     extra level needed for PDFs in this folder
//   deleteMinLevel  delete needs this level (inspection photos are evidence)
//   ownerSegment    the 2nd path segment is a user id; its owner may also delete
//   isPublic        readable without the URL signature
export const FOLDERS = {
  documents:             { types: [...PDF, ...IMG], maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 70, isPublic: true },
  media:                 { types: [...IMG, ...PDF], maxBytes: 20 * MB, minLevel: 1, pdfMinLevel: 45, deleteMinLevel: 70, isPublic: true },
  's2-inspections':      { types: IMG, maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 70 },
  's6-checklists':       { types: IMG, maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 70 },
  'form-submissions':    { types: [...IMG, ...PDF], maxBytes: 5 * MB, minLevel: 1, deleteMinLevel: 70 },
  'cadet-documents':     { types: [...IMG, ...PDF], maxBytes: 5 * MB, minLevel: 1, deleteMinLevel: 70, ownerSegment: true },
  'meeting-attachments': { types: [...PDF, ...PPT], maxBytes: 10 * MB, minLevel: 1, deleteMinLevel: 70 },
};

// Cleans a page-supplied path. Returns null when it is unusable.
export function cleanPath(path) {
  if (typeof path !== 'string') return null;
  const p = path.trim().replace(/^\/+/, '');
  if (!p || p.length > 400 || p.includes('..') || p.includes('\\') || /[\p{Cc}]/u.test(p)) return null;
  const parts = p.split('/');
  if (parts.length < 2 || parts.some((s) => !s)) return null;
  if (!FOLDERS[parts[0]]) return null;
  return parts.map((s) => s.replace(/[^a-zA-Z0-9._@ ()-]/g, '_')).join('/');
}

export function folderOf(path) {
  return FOLDERS[path.split('/')[0]] || null;
}

// Checks the first bytes against the declared type, so a file can't claim to
// be an image while being something else.
export function sniffMatches(bytes, type) {
  const b = new Uint8Array(bytes.slice(0, 16));
  const ascii = (from, len) => String.fromCharCode(...b.slice(from, from + len));
  switch (type) {
    case 'application/pdf': return ascii(0, 5) === '%PDF-';
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png': return b[0] === 0x89 && ascii(1, 3) === 'PNG';
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
    case PPT[0]: return b[0] === 0x50 && b[1] === 0x4b; // zip
    case PPT[1]: return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
    default: return false;
  }
}

const EXTENSIONS = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  [PPT[0]]: 'pptx', [PPT[1]]: 'ppt',
};

// Names of programs and web pages. Nothing here could run anyway (files sit in
// R2, which only hands back bytes, and are renamed), but a file called
// photo.php.jpg is never an honest upload.
const BLOCKED_NAME = /\.(php\d?|phtml|phar|jspx?|jspf|aspx?|ashx|cgi|pl|py|rb|sh|bash|exe|dll|msi|bat|cmd|com|scr|ps1|vbs|jar|war|m?js|html?|xhtml|svg|htaccess)(\.|$)/i;

export function isBlockedName(name) {
  // A trailing dot, space or null byte hides the real extension.
  return BLOCKED_NAME.test(String(name || '').replace(/[\s\0]+/g, ''));
}

// The path a file is stored at: the folders that were asked for, then a random
// name. The page never picks the name, so an upload can't replace another
// file, and one file's address says nothing about the next.
export function randomPath(path, type) {
  const folders = path.split('/').slice(0, -1);
  return [...folders, `${crypto.randomUUID()}.${EXTENSIONS[type]}`].join('/');
}

// The bytes to store for an upload, or null when the contents aren't really
// the declared type. Images are rebuilt (cleanImage.js); slides must be real
// presentations without macros.
export function safeContents(bytes, type) {
  if (!sniffMatches(bytes, type)) return null;
  if (type.startsWith('image/')) return cleanImage(bytes, type);
  if (type === PPT[0] && !isPlainPptx(new Uint8Array(bytes))) return null;
  return new Uint8Array(bytes);
}

// Reads the zip's table of contents: a presentation has ppt/presentation.xml,
// and macros live in vbaProject.bin.
function isPlainPptx(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= 0 && i > b.length - 22 - 65536; i--) {
    if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) return false;
  let at = v.getUint32(end + 16, true);
  const count = v.getUint16(end + 10, true);
  const names = [];
  for (let k = 0; k < count; k++) {
    if (at + 46 > b.length || v.getUint32(at, true) !== 0x02014b50) return false;
    const len = v.getUint16(at + 28, true);
    names.push(new TextDecoder().decode(b.subarray(at + 46, at + 46 + len)));
    at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return names.includes('ppt/presentation.xml') && !names.some((n) => /vbaproject|activex/i.test(n));
}

async function signature(env, key) {
  if (!env.APP_SECRET) throw new Error('APP_SECRET is not set for the Worker.');
  return (await hmacHex(env.APP_SECRET, `file:${key}`)).slice(0, 32);
}

export async function fileUrl(env, request, key) {
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${appUrl(env, request)}/files/${encoded}?t=${await signature(env, key)}`;
}

// GET/HEAD /files/<school_id>/<path>
export async function serveFile(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!env.FILES) return new Response('File storage is not configured', { status: 503 });
  const url = new URL(request.url);
  let key;
  try {
    key = url.pathname.slice('/files/'.length).split('/').map(decodeURIComponent).join('/');
  } catch {
    return new Response('Not Found', { status: 404 });
  }
  const parts = key.split('/');
  const folder = FOLDERS[parts[1]];
  if (parts.length < 3 || !folder || key.includes('..')) return new Response('Not Found', { status: 404 });
  if (!folder.isPublic && !(await safeEqual(url.searchParams.get('t') || '', await signature(env, key)))) {
    return new Response('Not Found', { status: 404 });
  }

  const obj = await env.FILES.get(key, { range: request.headers, onlyIf: request.headers });
  if (!obj) return new Response('Not Found', { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', folder.isPublic ? 'public, max-age=31536000, immutable' : 'private, max-age=3600');
  const type = headers.get('Content-Type') || 'application/octet-stream';
  // Images can't run script, but lock them down anyway; PDFs need the browser
  // viewer, which a sandbox would block.
  if (type.startsWith('image/')) headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  const fileName = (obj.customMetadata?.fileName || parts[parts.length - 1]).replace(/["\r\n]/g, '');
  const attach = url.searchParams.get('download') === '1' || PPT.includes(type);
  headers.set('Content-Disposition', `${attach ? 'attachment' : 'inline'}; filename="${fileName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);

  if (!('body' in obj)) return new Response(null, { status: 304, headers }); // onlyIf matched: not modified
  let status = 200;
  if (obj.range && request.headers.has('Range')) {
    const { offset = 0, length = obj.size - offset } = obj.range;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`);
    headers.set('Content-Length', String(length));
    status = 206;
  }
  return new Response(request.method === 'HEAD' ? null : obj.body, { status, headers });
}
