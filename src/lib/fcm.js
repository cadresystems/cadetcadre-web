// src/lib/fcm.js
//
// Push notifications with the browser's standard Web Push (replaces Firebase
// Cloud Messaging). The file name and functions are unchanged so pages keep
// working; the "token" is now this browser's push subscription endpoint.
//
// Subscriptions are saved in public.push_subscriptions through the
// save_push_subscription() database function. The Worker sends the pushes
// (worker/lib/push.js) and public/push-sw.js shows them.

import { supabase } from './supabase';

const SW_PATH = '/push-sw.js';

let _swRegistration = null;
async function getSwRegistration() {
  if (_swRegistration) return _swRegistration;
  if (!('serviceWorker' in navigator)) throw new Error('Service workers not supported');
  _swRegistration = await navigator.serviceWorker.register(SW_PATH, { scope: '/' });
  await navigator.serviceWorker.ready;
  return _swRegistration;
}

let _publicKey = null;
async function getPublicKey() {
  if (_publicKey) return _publicKey;
  const res = await fetch('/api/push-key');
  if (!res.ok) return null;
  _publicKey = (await res.json()).publicKey || null;
  return _publicKey;
}

function keyToBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function supported() {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
}

async function saveSubscription(sub) {
  const json = sub.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
}

/**
 * Ask for notification permission, subscribe this browser, and save the
 * subscription for the signed-in user. Returns the endpoint, or null if
 * permission was denied or push isn't set up on the server.
 */
export async function requestAndStoreToken(userId) {
  if (!supported()) return null;
  const publicKey = await getPublicKey();
  if (!publicKey) {
    console.warn('Push: the server has no VAPID key — push notifications disabled');
    return null;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;

  const sw = await getSwRegistration();
  let sub = await sw.pushManager.getSubscription();
  // A subscription made with an old key can't receive our pushes; replace it.
  const current = sub?.options?.applicationServerKey;
  if (sub && current) {
    const a = new Uint8Array(current);
    const b = keyToBytes(publicKey);
    if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) {
    sub = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  }
  if (userId) await saveSubscription(sub);
  return sub.endpoint;
}

/** Unsubscribe this browser and forget its subscription. */
export async function removeAndClearToken(userId, token) {
  let endpoint = token;
  try {
    const sw = await getSwRegistration();
    const sub = await sw.pushManager.getSubscription();
    if (sub) {
      endpoint = endpoint || sub.endpoint;
      await sub.unsubscribe();
    }
  } catch (err) {
    console.warn('Push: unsubscribe failed (subscription may already be gone)', err);
  }
  if (userId && endpoint) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  }
}

/**
 * This browser's current endpoint without asking for permission, or null.
 */
export async function getCurrentToken() {
  if (!supported() || Notification.permission !== 'granted') return null;
  try {
    const sw = await getSwRegistration();
    const sub = await sw.pushManager.getSubscription();
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}

/**
 * Pushes that arrive while a tab is focused are handed to the page instead of
 * shown as a system notification. callback({ notification: { title, body }, data }).
 * Returns an unsubscribe function.
 */
export function onForegroundMessage(callback) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const handler = (event) => {
    if (event.data?.type === 'push') callback(event.data.payload);
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}
