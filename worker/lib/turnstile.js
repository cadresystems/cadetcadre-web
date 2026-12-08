// Cloudflare Turnstile check for public forms (/api/contact, /api/school-request).
//
// Only enforced when both halves are set: TURNSTILE_SECRET_KEY (Worker secret)
// and TURNSTILE_SITE_KEY (passed by the deploy from VITE_TURNSTILE_SITE_KEY,
// the key the page needs to run the check). With only the secret, the page
// never gets a token, so enforcing would reject every visitor; we skip the
// check instead and log why. The forms keep their honeypot and rate limits.

export function turnstileEnforced(env) {
  if (!env.TURNSTILE_SECRET_KEY) return false;
  if (!env.TURNSTILE_SITE_KEY) {
    console.warn('TURNSTILE_SECRET_KEY is set but TURNSTILE_SITE_KEY is not, so the page has no bot check. Skipping it. Set the VITE_TURNSTILE_SITE_KEY repository variable and redeploy.');
    return false;
  }
  return true;
}

export async function turnstileOk(env, token, ip) {
  if (!turnstileEnforced(env)) return true;
  if (!token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', String(token));
  form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  return !!data.success;
}
