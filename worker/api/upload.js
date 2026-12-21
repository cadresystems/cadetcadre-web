// PUT /api/upload?path=<folder>/<...>/<file>
//
// Stores the request body in R2 at <school_id>/<path> for the signed-in
// account. Body: the raw file. Headers: Authorization: Bearer <token>,
// Content-Type: the file's type, X-File-Name: the original name (optional,
// URI-encoded). Replaces Firebase Storage uploads and Cloudinary signed uploads.
//
// Returns { url, storagePath, fileName, bytes, contentType }.

import { requireUser } from '../lib/auth.js';
import { adminClient } from '../lib/supabase.js';
import { fail, json, methodNotAllowed } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { cleanPath, folderOf, sniffMatches, fileUrl } from '../lib/files.js';

export default async function upload(request, env) {
  if (request.method !== 'PUT' && request.method !== 'POST') return methodNotAllowed('PUT, POST');
  if (!env.FILES) return fail(503, 'File storage is not configured');

  const { user, profile: own } = await requireUser(request, env, { allowNoProfile: true });
  const params = new URL(request.url).searchParams;

  // ?school=<id>: a CadetCadre admin uploading for a school (running its
  // setup wizard from /admin/platform/setup). Stored under that school, with
  // the folder's level rules waived.
  let profile = own;
  const forSchool = params.get('school');
  if (forSchool) {
    const db = adminClient(env);
    const { data: adminRow, error } = await db.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!adminRow) return fail(403, 'Only CadetCadre admins can upload for another school.');
    const { data: school, error: sErr } = await db.from('schools').select('id').eq('id', forSchool).maybeSingle();
    if (sErr && sErr.code !== '22P02') throw new Error(sErr.message);
    if (!school) return fail(404, 'School not found');
    profile = { school_id: school.id, level: Infinity };
  } else if (!profile) {
    return fail(403, 'User not found');
  }
  if (profile.level < 1) return fail(403, 'Your account must be approved before you can upload files.');

  const rl = await checkRateLimit(env, `upload:${user.id}`, 60, 600);
  if (!rl.allowed) return fail(429, 'Too many uploads. Try again in a few minutes.');

  const path = cleanPath(params.get('path'));
  if (!path) return fail(400, 'Invalid upload path');
  const folder = folderOf(path);

  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!folder.types.includes(type)) return fail(415, 'That file type is not allowed here.');
  if (type === 'application/pdf' && folder.pdfMinLevel && profile.level < folder.pdfMinLevel) {
    return fail(403, 'Command-tier role required for document uploads');
  }
  if (profile.level < folder.minLevel) return fail(403, 'Insufficient permission');

  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > folder.maxBytes) return fail(413, tooLarge(declared, folder.maxBytes));
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return fail(400, 'The file is empty.');
  if (bytes.byteLength > folder.maxBytes) return fail(413, tooLarge(bytes.byteLength, folder.maxBytes));
  if (!sniffMatches(bytes, type)) return fail(415, 'The file contents do not match its type.');

  let fileName = path.split('/').pop();
  try {
    const raw = request.headers.get('X-File-Name');
    if (raw) fileName = decodeURIComponent(raw).replace(/[\r\n"]/g, '').slice(0, 200) || fileName;
  } catch { /* keep the path's name */ }

  const key = `${profile.school_id}/${path}`;
  await env.FILES.put(key, bytes, {
    httpMetadata: { contentType: type },
    customMetadata: { fileName, uploadedBy: user.id },
  });

  return json({
    url: await fileUrl(env, request, key),
    storagePath: path,
    fileName,
    bytes: bytes.byteLength,
    contentType: type,
  });
}

function tooLarge(got, max) {
  return `File is too large (${(got / 1024 / 1024).toFixed(1)} MB). Maximum is ${Math.round(max / 1024 / 1024)} MB.`;
}
