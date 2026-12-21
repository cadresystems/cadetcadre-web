// Personnel files (DD 3200, certifications, ...): upload and open through the
// Worker's /api/private-file. There are no shareable links: opening asks the
// database for a one-time ticket, which it only gives to people its
// row-level security lets see the file. See worker/api/private-file.js.

import { supabase } from './supabase';

const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png'];
export const PRIVATE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
export const PRIVATE_MAX_MB = 10;

// A message for a file the Worker would refuse, or null when it looks fine.
// pdfOnly / maxMb match the kind's limits in worker/api/private-file.js.
export function privateFileProblem(file, { pdfOnly = false, maxMb = PRIVATE_MAX_MB } = {}) {
  if (!file) return 'Choose a file.';
  if (pdfOnly ? file.type !== 'application/pdf' : !ACCEPT.includes(file.type)) return pdfOnly ? 'Upload a PDF.' : 'Upload a PDF, JPEG or PNG.';
  if (file.size > maxMb * 1024 * 1024) return `The file is larger than ${maxMb} MB.`;
  if (!file.size) return 'The file is empty.';
  return null;
}

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again to upload files.');
  return token;
}

// Resolves to { fileKey, fileName, bytes, contentType }.
export async function uploadPrivateFile(kind, file, limits) {
  const problem = privateFileProblem(file, limits);
  if (problem) throw new Error(problem);
  const res = await fetch(`/api/private-file?kind=${encodeURIComponent(kind)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': file.type,
      'X-File-Name': encodeURIComponent(file.name || kind),
    },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
  return data;
}

// Opens a file in a new tab. The tab is opened right away (inside the click),
// so pop-up blockers allow it, and pointed at the file once the ticket is in.
export async function openPrivateFile(kind, id) {
  const tab = window.open('', '_blank');
  try {
    const { data, error } = await supabase.rpc('private_file_ticket', { p_kind: kind, p_id: id });
    if (error) throw error;
    const url = `/api/private-file?t=${encodeURIComponent(data)}`;
    if (tab) tab.location.href = url; else window.location.assign(url);
  } catch (e) {
    tab?.close();
    throw e;
  }
}
