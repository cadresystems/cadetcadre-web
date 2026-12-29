// Uploads a file to the site's R2 storage through the Worker (PUT /api/upload).
// The Worker stores it under the signed-in account's school and checks the
// folder's type and size rules (worker/lib/files.js).
//
// path: '<folder>/<...>/<name>', folder one of documents, media, s2-inspections,
// s6-checklists, form-submissions, cadet-documents, meeting-attachments.
//
// Resolves to { url, storagePath, fileName, bytes, contentType }.

import { supabase } from '../lib/supabase';
import { reportError } from '../lib/monitoring';
import { assertNotVisiting } from '../lib/visit';

export function safeFileName(name) {
  return String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again to upload files.');
  return token;
}

// school: only for CadetCadre admins uploading on a school's behalf (setup
// wizard run from /admin/platform/setup); the Worker checks they're an admin.
export async function uploadToR2(file, path, { onProgress, contentType, school } = {}) {
  assertNotVisiting();
  const token = await accessToken();
  const type = contentType || file.type || 'application/octet-stream';
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const forSchool = school ? `&school=${encodeURIComponent(school)}` : '';
    xhr.open('PUT', `/api/upload?path=${encodeURIComponent(path)}${forSchool}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', type);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || path.split('/').pop()));
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) {
        if (onProgress) onProgress(100);
        resolve(data);
      } else {
        const err = Object.assign(new Error(data.error || `Upload failed (${xhr.status})`), { status: xhr.status });
        reportError(err, 'files.upload', { folder: String(path).split('/')[0] });
        reject(err);
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed — check your connection and try again.'));
    xhr.send(file);
  });
}

// Deletes a file by the storagePath an upload returned.
export async function deleteFromR2(storagePath) {
  const token = await accessToken();
  const res = await fetch('/api/storage-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ storagePath }),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(error || `Delete failed (${res.status})`);
  }
}
