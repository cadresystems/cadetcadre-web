// Document uploads that used to go to Cloudinary's signed raw upload. They now
// go to R2 through the Worker. A folder under documents/ stays there (public,
// like the documents page); anything else goes under media/.

import { validateUpload } from './validateUpload';
import { uploadToR2, safeFileName } from './r2Upload';

/**
 * Upload a document (PDF or WebP image).
 *
 * @param {File}   file
 * @param {string} folder   e.g. 'documents/regulations'
 * @returns {Promise<{ url: string, fileName: string, bytes: number }>}
 */
export async function uploadPdfSigned(file, folder = 'documents') {
  const { valid, error, detectedType } = await validateUpload(file, 'document');
  if (!valid) throw new Error(error);

  const clean = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'documents';
  const base = clean === 'documents' || clean.startsWith('documents/') ? clean : `media/${clean}`;
  const path = `${base}/${Date.now()}_${safeFileName(file.name)}`;
  const res = await uploadToR2(file, path, { contentType: detectedType });
  return { url: res.url, fileName: file.name, bytes: file.size };
}
