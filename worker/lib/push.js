// Sends Web Push notifications to people in a school and deletes
// subscriptions the push service says are gone.

import { adminClient } from './supabase.js';
import { sendWebPush } from './webpush.js';

// target: { schoolId, userIds? } — userIds omitted means every approved,
// non-suspended member of the school.
// message: { title, body, data?, tag?, url? }
export async function pushToSchool(env, { schoolId, userIds }, message) {
  const db = adminClient(env);
  let ids = userIds;
  if (!ids) {
    const { data, error } = await db.from('profiles').select('user_id')
      .eq('school_id', schoolId).eq('approved', true).eq('suspended', false);
    if (error) throw new Error(error.message);
    ids = (data || []).map((r) => r.user_id);
  }
  if (!ids.length) return { sent: 0, failed: 0, devices: 0 };

  const subs = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('school_id', schoolId).in('user_id', ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    subs.push(...(data || []));
  }
  if (!subs.length) return { sent: 0, failed: 0, devices: 0 };

  const payload = {
    title: String(message.title || '').slice(0, 120),
    body: String(message.body || '').slice(0, 500),
    tag: message.tag || 'cadetcadre-push',
    data: { url: message.url || '/admin', ...(message.data || {}) },
  };

  const results = [];
  for (let i = 0; i < subs.length; i += 50) {
    const chunk = subs.slice(i, i + 50);
    results.push(...await Promise.all(chunk.map(async (s) => ({ id: s.id, ...(await sendWebPush(env, s, payload)) }))));
  }
  const gone = results.filter((r) => r.gone).map((r) => r.id);
  if (gone.length) {
    const { error } = await db.from('push_subscriptions').delete().in('id', gone);
    if (error) console.error('push: stale subscription cleanup failed', error.message);
  }
  return {
    sent: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    devices: subs.length,
  };
}
