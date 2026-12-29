// Photo and document uploads with a storagePath the page keeps so it can
// delete the file later (S2 inspections, S6 checklists, S1 form submissions,
// meeting attachments, cadet documents). Files go to R2 through the Worker
// (see r2Upload.js), under the signed-in account's school.
//
// Each upload returns { url, storagePath, fileName, bytes }.

import { validateUpload, validateCadetDocument, redrawPhoto } from './validateUpload';
import { uploadToR2, deleteFromR2, safeFileName } from './r2Upload';

/**
 * Upload an already-validated File to an explicit path, e.g.
 * "form-submissions/evtId/sub_123.jpg" or "meeting-attachments/123_deck.pptx".
 *
 * @param {File}     file
 * @param {string}   path
 * @param {Function} [onProgress] - optional callback(percent: number)
 * @returns {Promise<{ url: string, storagePath: string, fileName: string, bytes: number }>}
 */
export async function uploadFileToPath(file, path, onProgress) {
  const res = await uploadToR2(file, path, { onProgress, contentType: file.type || contentTypeFromName(path) });
  return { url: res.url, storagePath: res.storagePath, fileName: file.name, bytes: file.size };
}

function contentTypeFromName(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  return {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  }[ext] || 'application/octet-stream';
}

/**
 * Upload a photo.
 * @param {File}     file
 * @param {string}   folder    - 's2-inspections' or 's6-checklists'
 * @param {Function} [onProgress]
 * @returns {Promise<{ url: string, storagePath: string, fileName: string, bytes: number }>}
 */
export async function uploadPhotoToStorage(file, folder, onProgress) {
  const { valid, error, detectedType } = await validateUpload(file, 'image');
  if (!valid) throw new Error(error);
  // Save it as a fresh image. If this browser can't open the photo, send the
  // original (the Worker strips its metadata), except HEIC, which most
  // computers couldn't show to whoever reviews it.
  let photo = file;
  let type = detectedType;
  try {
    photo = await redrawPhoto(file);
    type = 'image/jpeg';
  } catch {
    if (detectedType === 'image/heic') {
      throw new Error('This browser can\'t open HEIC photos. Take the photo as JPEG (iPhone: Settings, Camera, Formats, Most Compatible) or upload it from your iPhone.');
    }
  }
  const path = `${folder}/${Date.now()}_${safeFileName(photo.name)}`;
  const res = await uploadToR2(photo, path, { onProgress, contentType: type });
  return { url: res.url, storagePath: res.storagePath, fileName: file.name, bytes: res.bytes };
}

/**
 * Upload a cadet's yearly form document (JPEG, WebP, PNG→JPEG, or PDF) to
 * cadet-documents/{uid}/{timestamp}_{filename}.
 *
 * @returns {Promise<{ url, storagePath, fileName, bytes, wasConverted }>}
 */
export async function uploadCadetDocument(file, uid, onProgress) {
  const { valid, error, file: outFile, wasConverted } = await validateCadetDocument(file);
  if (!valid) throw new Error(error);
  const path = `cadet-documents/${uid}/${Date.now()}_${safeFileName(outFile.name)}`;
  const result = await uploadFileToPath(outFile, path, onProgress);
  return { ...result, wasConverted };
}

/**
 * Delete a photo by its storage path. Ignores errors (the file may already be
 * gone), as before.
 * @param {string} storagePath
 */
export async function deletePhotoFromStorage(storagePath) {
  if (!storagePath) return;
  try {
    await deleteFromR2(storagePath);
  } catch (err) {
    console.warn('Photo deletion warning:', err.message);
  }
}
