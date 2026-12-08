// Sentry for the Worker (@sentry/cloudflare). Off unless the SENTRY_DSN
// secret is set. Errors only, and nothing that identifies a person: no
// request bodies, no cookies or Authorization headers, no query strings
// (invite, reset and file-signature tokens live there), no IP addresses.

function scrubUrl(url) {
  if (typeof url !== 'string' || !url) return url;
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

const KEEP_HEADERS = new Set(['content-type', 'user-agent', 'cf-ray', 'accept']);

export function scrubWorkerEvent(event) {
  const req = event.request;
  if (req) {
    if (req.url) req.url = scrubUrl(req.url);
    delete req.query_string;
    delete req.cookies;
    delete req.data;
    if (req.headers) {
      for (const k of Object.keys(req.headers)) {
        if (!KEEP_HEADERS.has(k.toLowerCase())) delete req.headers[k];
      }
    }
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  for (const b of event.breadcrumbs || []) {
    if (b.data?.url) b.data.url = scrubUrl(b.data.url);
  }
  return event;
}

export function sentryOptions(env) {
  if (!env?.SENTRY_DSN) return undefined;
  return {
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT || 'production',
    release: env.SENTRY_RELEASE || undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubWorkerEvent,
  };
}
