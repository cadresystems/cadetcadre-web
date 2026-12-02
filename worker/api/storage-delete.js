// POST /api/storage-delete
//
// Deletes one of the caller's school's files from R2.
// Body:    { storagePath: "form-submissions/..." }  (the path the upload returned)
// Headers: Authorization: Bearer <token>
//
// Who may delete is set per folder in worker/lib/files.js (deleteMinLevel):
// form-submissions and meeting-attachments need staff (70+), as before.

import { requireUser } from '../lib/auth.js';
import { fail, json, methodNotAllowed, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { cleanPath, folderOf } from '../lib/files.js';

export default async function storageDelete(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  if (!env.FILES) return fail(503, 'File storage is not configured');

  const { storagePath, idToken } = await readJson(request);
  if (!storagePath || typeof storagePath !== 'string') return fail(400, 'Missing storagePath');

  const { user, profile } = await requireUser(request, env, { token: idToken });

  // Accept the path with or without the school prefix, but only ever for the
  // caller's own school.
  let path = storagePath.replace(/^\/+/, '');
  if (path.startsWith(`${profile.school_id}/`)) path = path.slice(profile.school_id.length + 1);
  const clean = cleanPath(path);
  if (!clean || clean !== path) return fail(400, 'Invalid path');
  const folder = folderOf(clean);

  const rl = await checkRateLimit(env, `storage-delete:${user.id}`, 60, 3600);
  if (!rl.allowed) return fail(429, 'Rate limit exceeded — try again later.', {}, { 'Retry-After': '3600' });

  const isOwner = folder.ownerSegment && clean.split('/')[1] === user.id;
  if (profile.level < 1 || (!isOwner && profile.level < folder.deleteMinLevel)) {
    return fail(403, 'Insufficient permission');
  }

  await env.FILES.delete(`${profile.school_id}/${clean}`);
  return json({ success: true });
}
