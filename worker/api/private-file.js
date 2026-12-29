// /api/private-file: personnel files (DD 3200, certifications, ...) that only
// the people allowed by the database may open. No shareable links.
//
//   PUT /api/private-file?kind=dd3200
//     Body: the file (PDF, JPEG or PNG). Headers: Authorization: Bearer
//     <token>, Content-Type, X-File-Name (optional, URI-encoded).
//     Stores it in R2 at private/<user id>/<kind>/<random>.<ext> and returns
//     { fileKey, fileName, bytes, contentType }. The page then saves its row
//     (the database only accepts the caller's own private/<id>/<kind>/ keys).
//     Works for accounts without a school profile (district staff).
//
//   GET /api/private-file?t=<ticket>
//     The page gets a one-time, 2-minute ticket from private_file_ticket()
//     in the database, which checks the caller's own row-level security, and
//     opens this URL. The ticket is used up here.
//
// See supabase/migrations/20261221050000_dd3200_private_files.sql.

import { requireUser } from '../lib/auth.js';
import { adminClient, must } from '../lib/supabase.js';
import { fail, json, methodNotAllowed } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { isBlockedName, safeContents } from '../lib/files.js';

const MB = 1024 * 1024;
export const PRIVATE_KINDS = {
  dd3200: { types: ['application/pdf', 'image/jpeg', 'image/png'], maxBytes: 10 * MB },
  cert: { types: ['application/pdf', 'image/jpeg', 'image/png'], maxBytes: 10 * MB },
  district_doc: { types: ['application/pdf'], maxBytes: 20 * MB },
};
const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

export default async function privateFile(request, env) {
  if (!env.FILES) return fail(503, 'File storage is not configured');
  if (request.method === 'GET' || request.method === 'HEAD') return download(request, env);
  if (request.method === 'PUT' || request.method === 'POST') return uploadPrivate(request, env);
  return methodNotAllowed('GET, HEAD, PUT, POST');
}

async function uploadPrivate(request, env) {
  const { user } = await requireUser(request, env, { allowNoProfile: true });
  const rl = await checkRateLimit(env, `private-upload:${user.id}`, 30, 600);
  if (!rl.allowed) return fail(429, 'Too many uploads. Try again in a few minutes.');

  const kindName = new URL(request.url).searchParams.get('kind') || '';
  const kind = Object.hasOwn(PRIVATE_KINDS, kindName) ? PRIVATE_KINDS[kindName] : null;
  if (!kind) return fail(400, 'Unknown file kind');

  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!kind.types.includes(type)) return fail(415, kind.types.length === 1 ? 'Upload a PDF.' : 'Upload a PDF, JPEG or PNG.');
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > kind.maxBytes) return fail(413, tooLarge(declared, kind.maxBytes));
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return fail(400, 'The file is empty.');
  if (bytes.byteLength > kind.maxBytes) return fail(413, tooLarge(bytes.byteLength, kind.maxBytes));
  const contents = safeContents(bytes, type);
  if (!contents) return fail(415, 'The file is damaged or its contents do not match its type.');

  let fileName = `${kindName}.${EXT[type]}`;
  try {
    const raw = request.headers.get('X-File-Name');
    if (raw) fileName = decodeURIComponent(raw).replace(/[\r\n"\\/]/g, '').trim().slice(0, 200) || fileName;
  } catch { /* keep the default name */ }
  if (isBlockedName(fileName)) return fail(415, 'That kind of file can\'t be uploaded.');

  const fileKey = `private/${user.id}/${kindName}/${crypto.randomUUID()}.${EXT[type]}`;
  await env.FILES.put(fileKey, contents, {
    httpMetadata: { contentType: type },
    customMetadata: { fileName, uploadedBy: user.id },
  });
  return json({ fileKey, fileName, bytes: contents.byteLength, contentType: type });
}

async function download(request, env) {
  const url = new URL(request.url);
  const ticket = url.searchParams.get('t') || '';
  if (!/^[0-9a-f]{64}$/.test(ticket)) return new Response('Not Found', { status: 404 });
  const rows = must(await adminClient(env).rpc('take_private_file_ticket', { p_token: ticket }));
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row?.file_key || !row.file_key.startsWith('private/')) {
    return new Response('This link has expired. Go back and open the file again.', { status: 404 });
  }
  const obj = await env.FILES.get(row.file_key);
  if (!obj) return new Response('Not Found', { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  const type = headers.get('Content-Type') || 'application/octet-stream';
  if (type.startsWith('image/')) headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  const name = (row.file_name || obj.customMetadata?.fileName || 'file').replace(/["\r\n]/g, '');
  const attach = url.searchParams.get('download') === '1';
  headers.set('Content-Disposition', `${attach ? 'attachment' : 'inline'}; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
  return new Response(request.method === 'HEAD' ? null : obj.body, { status: 200, headers });
}

function tooLarge(got, max) {
  return `File is too large (${(got / MB).toFixed(1)} MB). Maximum is ${Math.round(max / MB)} MB.`;
}
