// GET /api/calendar.ics?school=<slug>
//
// A school's public events calendar for calendar apps to subscribe to
// (webcal://<site>/api/calendar.ics?school=<slug>). Without ?school= it serves
// DEFAULT_SCHOOL_SLUG, or the only active school when there is just one.

import { appUrl, clientIp, methodNotAllowed } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { adminClient } from '../lib/supabase.js';
import { buildCalendar, rowToEvent } from '../lib/ics.js';

export async function findSchool(env, slug) {
  const db = adminClient(env);
  slug = slug || env.DEFAULT_SCHOOL_SLUG;
  let q = db.from('schools').select('id, slug, name, short_name, branding').eq('status', 'active');
  if (slug) q = q.eq('slug', slug);
  const { data } = await q.limit(2);
  return data?.length === 1 ? data[0] : null;
}

export default async function calendarIcs(request, env) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  const rl = await checkRateLimit(env, `calendar-ics:${clientIp(request)}`, 30, 60);
  if (!rl.allowed) return new Response('Too Many Requests', { status: 429 });

  const school = await findSchool(env, new URL(request.url).searchParams.get('school'));
  if (!school) return new Response('Calendar not found', { status: 404 });

  const { data, error } = await adminClient(env).from('events').select('*')
    .eq('school_id', school.id).order('date').limit(1000);
  if (error) {
    console.error('calendar.ics error:', error.message);
    return new Response('Internal error', { status: 500 });
  }
  const base = appUrl(env, request);
  const body = buildCalendar({
    prodId: `-//CadetCadre//${school.slug}//EN`,
    name: school.name,
    description: `${school.name} events calendar`,
    relId: `${school.slug}-public-calendar`,
    timezone: school.branding?.timezone || 'America/New_York',
    host: new URL(base).host,
    url: `${base}/events`,
    events: (data || []).filter((r) => !r.is_private).map(rowToEvent),
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${school.slug}.ics"`,
      'Cache-Control': 'public, max-age=21600',
    },
  });
}
