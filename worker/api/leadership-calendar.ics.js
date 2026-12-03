// GET /api/leadership-calendar.ics
//
//   ?action=token  Signed-in command tier (45+) gets their school's private
//                  subscription URL: { url }.
//   ?s=<school id>&t=<token>  The feed: public events plus the school's
//                  leadership_calendar events. The token is derived from
//                  APP_SECRET and the school id (worker/lib/tokens.js), so each
//                  school has its own and nothing is stored.

import { requireUser } from '../lib/auth.js';
import { appUrl, clientIp, fail, json, methodNotAllowed } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';
import { safeEqual, schoolToken } from '../lib/tokens.js';
import { buildCalendar, rowToEvent } from '../lib/ics.js';

export default async function leadershipCalendar(request, env) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  const params = new URL(request.url).searchParams;

  if (params.get('action') === 'token') {
    const { profile } = await requireUser(request, env);
    if (profile.level < 45) return fail(403, 'Leadership calendar requires command-tier role or above.');
    if (!env.APP_SECRET) return fail(503, 'Calendar not configured.');
    const t = await schoolToken(env, 'leadership-calendar', profile.school_id);
    return json({ url: `${appUrl(env, request)}/api/leadership-calendar.ics?s=${profile.school_id}&t=${t}` });
  }

  const rl = await checkRateLimit(env, `leadership-cal:${clientIp(request)}`, 20, 60);
  if (!rl.allowed) return new Response('Too Many Requests', { status: 429 });

  const sid = params.get('s') || '';
  if (!/^[0-9a-f-]{36}$/i.test(sid) || !env.APP_SECRET
      || !(await safeEqual(params.get('t') || '', await schoolToken(env, 'leadership-calendar', sid)))) {
    return new Response('Unauthorized', { status: 401 });
  }

  const db = adminClient(env);
  const [{ data: school }, pub, priv] = await Promise.all([
    db.from('schools').select('id, slug, name, branding').eq('id', sid).maybeSingle(),
    db.from('events').select('*').eq('school_id', sid).order('date').limit(1000),
    db.from('leadership_calendar').select('*').eq('school_id', sid).order('date').limit(1000),
  ]);
  if (!school) return new Response('Unauthorized', { status: 401 });
  if (pub.error || priv.error) {
    console.error('leadership-calendar.ics error:', pub.error?.message || priv.error?.message);
    return new Response('Internal error', { status: 500 });
  }
  const events = [
    ...(pub.data || []).map((r) => ({ ...rowToEvent(r), private: false })),
    ...(priv.data || []).map((r) => ({ ...rowToEvent(r), private: true })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const body = buildCalendar({
    prodId: `-//CadetCadre//${school.slug} Leadership//EN`,
    name: `${school.name} — Leadership Calendar`,
    description: 'Leadership calendar — public + command-level events',
    relId: `${school.slug}-leadership-calendar`,
    timezone: school.branding?.timezone || 'America/New_York',
    host: new URL(appUrl(env, request)).host,
    events,
    uidPrefix: 'ldr-',
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${school.slug}-leadership.ics"`,
      'Cache-Control': 'private, max-age=21600',
    },
  });
}
