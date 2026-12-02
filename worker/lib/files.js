// File storage in Cloudflare R2 (binding FILES, bucket cadetcadre-files).
// Replaces Firebase Storage and Cloudinary.
//
// Objects are stored at <school_id>/<path>, where <path> is what the page asked
// for (for example form-submissions/<event>/<id>_<time>_scan.jpg). Pages keep
// <path> as the "storagePath", exactly as with Firebase, and the Worker adds the
// school prefix from the signed-in account, so a school can never write or
// delete another school's files.
//
// File URLs are /files/<school_id>/<path>?t=<signature>. Folders that were
// public in Firebase (documents, media) can be read without the signature;
// the rest need it, which works like a Firebase download token: whoever has
// the URL the app stored can open the file.

import { hmacHex, safeEqual } from './tokens.js';
import { appUrl } from './http.js';

const MB = 1024 * 1024;
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO = [...IMG, 'image/heic', 'image/heif'];
const PDF = ['application/pdf'];
const PPT = [
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
];

// Upload and delete rules per top-level folder, carried over from
// storage.rules and api/cloudinary-sign.js.
//   minLevel        upload needs this role level (approved accounts only)
//   pdfMinLevel     extra level needed for PDFs in this folder
//   deleteMinLevel  delete needs this level (0 = any approved member)
//   ownerSegment    the 2nd path segment is a user id; its owner may also delete
//   isPublic        readable without the URL signature
export const FOLDERS = {
  documents:             { types: [...PDF, ...IMG], maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 70, isPublic: true },
  media:                 { types: [...IMG, ...PDF], maxBytes: 20 * MB, minLevel: 1, pdfMinLevel: 45, deleteMinLevel: 70, isPublic: true },
  's2-inspections':      { types: PHOTO, maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 0 },
  's6-checklists':       { types: PHOTO, maxBytes: 20 * MB, minLevel: 1, deleteMinLevel: 0 },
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
    case 'image/heic':
    case 'image/heif': return ascii(4, 4) === 'ftyp';
    case PPT[0]: return b[0] === 0x50 && b[1] === 0x4b; // zip
    case PPT[1]: return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
    default: return false;
  }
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
