// GET /api/push-key — the public VAPID key browsers need to subscribe to Web Push.
import { json, fail, methodNotAllowed } from '../lib/http.js';

export default async function pushKey(request, env) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  if (!env.VAPID_PUBLIC_KEY) return fail(503, 'Push notifications are not configured');
  return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, { 'Cache-Control': 'public, max-age=3600' });
}
