// Small HTTP helpers shared by the Worker's API modules.

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

// An error response with the { error } body the pages already read.
export function fail(status, error, extra = {}, headers = {}) {
  return json({ error, ...extra }, status, headers);
}

export function methodNotAllowed(allow) {
  return fail(405, 'Method not allowed', {}, { Allow: allow });
}

// Parses a JSON body; returns {} when there is none or it is not JSON, the
// same as Vercel's req.body for a bad body.
export async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

// Cloudflare sets CF-Connecting-IP on every request.
export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
    || 'unknown';
}

export function bearerToken(request) {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() || null : null;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// The site's own origin, for links in emails and file URLs. APP_URL wins so
// links stay on the public domain when a request came in on workers.dev.
export function appUrl(env, request) {
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, '');
  if (request) return new URL(request.url).origin;
  return 'https://cadetcadre.com';
}
