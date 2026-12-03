// PDF and attachment uploads (newsletters, regulations, S5 shop, announcements).
// Files go to R2 through the Worker (see r2Upload.js) at
//   documents/{folder}/{timestamp}_{filename}
// and are publicly readable, as the Firebase Storage documents/ path was.

import { validateUpload } from './validateUpload';
import { uploadToR2, safeFileName } from './r2Upload';

/**
 * Upload a PDF.
 *
 * @param {File}   file
 * @param {string} folder   — subfolder under `documents/` (e.g. 'newsletters')
 * @param {function} [onProgress] — optional callback(percent: number)
 * @returns {Promise<{ url: string, fileName: string, bytes: number }>}
 */
export async function uploadPdfToStorage(file, folder = 'documents', onProgress) {
  const { valid, error, detectedType } = await validateUpload(file, 'document');
  if (!valid) throw new Error(error);
  const path = `documents/${folder}/${Date.now()}_${safeFileName(file.name)}`;
  const res = await uploadToR2(file, path, { onProgress, contentType: detectedType || 'application/pdf' });
  return { url: res.url, fileName: file.name, bytes: file.size };
}

/**
 * Upload a PDF or image (JPEG, PNG, WebP) for announcements.
 *
 * @param {File}   file
 * @param {string} folder   — subfolder under `documents/` (e.g. 'announcements')
 * @param {function} [onProgress] — optional callback(percent: number)
 * @returns {Promise<{ url: string, fileName: string, bytes: number, type: 'pdf'|'image' }>}
 */
export async function uploadAnnouncementAttachment(file, folder = 'announcements', onProgress) {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const { valid, error, detectedType } = await validateUpload(file, isPdf ? 'document' : 'image');
  if (!valid) throw new Error(error);
  const path = `documents/${folder}/${Date.now()}_${safeFileName(file.name)}`;
  const contentType = isPdf ? 'application/pdf' : (detectedType || file.type);
  const res = await uploadToR2(file, path, { onProgress, contentType });
  return { url: res.url, fileName: file.name, bytes: file.size, type: isPdf ? 'pdf' : 'image' };
}
