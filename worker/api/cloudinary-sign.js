// GET /api/cloudinary-sign — kept so old links keep working.
//
// Cloudinary is gone: uploads go to R2 through /api/upload. The pages still
// send document downloads here (?download=1&url=<file url>), so this redirects
// a /files/ URL to the same file with ?download=1. Anything else gets 404.

import { fail, methodNotAllowed } from '../lib/http.js';

export default async function cloudinarySign(request) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  const params = new URL(request.url).searchParams;
  if (params.get('download') !== '1') {
    return fail(410, 'Cloudinary uploads were replaced; upload through /api/upload.');
  }
  let target;
  try {
    target = new URL(params.get('url') || '', request.url);
  } catch {
    return fail(400, 'Invalid URL');
  }
  if (target.origin !== new URL(request.url).origin && !target.pathname.startsWith('/files/')) {
    return fail(404, 'Unknown file');
  }
  if (!target.pathname.startsWith('/files/')) return fail(404, 'Unknown file');
  target.searchParams.set('download', '1');
  return new Response(null, {
    status: 302,
    headers: { Location: `${target.pathname}${target.search}`, 'Cache-Control': 'no-store' },
  });
}
