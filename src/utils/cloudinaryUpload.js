// Image (and document) uploads that used to go to Cloudinary. They now go to
// R2 through the Worker at media/{folder}/..., keeping the same function and
// result shape ({ secure_url, bytes, fileName }), so pages don't change.

import { validateUpload } from './validateUpload';
import { convertToWebp } from './convertToWebp';
import { uploadToR2, safeFileName } from './r2Upload';

/**
 * @param {File}   file
 * @param {'image' | 'document'} kind
 * @param {string} [folder='photos']
 * @returns {Promise<{secure_url: string, url: string, bytes: number, fileName: string, storagePath: string}>}
 */
export async function uploadToCloudinary(file, kind, folder = 'photos') {
  const { valid, error, detectedType } = await validateUpload(file, kind);
  if (!valid) throw new Error(error);

  const uploadFile = kind === 'image' && detectedType !== 'image/webp'
    ? await convertToWebp(file)
    : file;
  const type = uploadFile === file ? detectedType : (uploadFile.type || 'image/webp');

  const cleanFolder = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '') || 'photos';
  const path = `media/${cleanFolder}/${Date.now()}_${safeFileName(uploadFile.name)}`;
  const res = await uploadToR2(uploadFile, path, { contentType: type });
  return { secure_url: res.url, url: res.url, bytes: res.bytes, fileName: uploadFile.name, storagePath: res.storagePath };
}
