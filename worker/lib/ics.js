// iCalendar helpers for the calendar feeds.

export const icsEsc = (s = '') =>
  String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Folds lines at 75 octets (RFC 5545 §3.1). Counts UTF-16 units, close enough
// for calendar clients, as before.
export const icsFold = (line) => {
  if (line.length <= 75) return line;
  const chunks = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) chunks.push(` ${line.slice(i, i + 74)}`);
  return chunks.join('\r\n');
};

const ymd = (s) => String(s || '').slice(0, 10);

// events: [{ id, title, date, endDate, type, location, time, description, private? }]
export function buildCalendar({ prodId, name, description, relId, timezone, host, url, events, uidPrefix = '' }) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${prodId}`,
    icsFold(`X-WR-CALNAME:${icsEsc(name)}`), icsFold(`X-WR-CALDESC:${icsEsc(description)}`),
    `X-WR-TIMEZONE:${timezone}`, `X-WR-RELCALID:${relId}`,
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
  ];
  for (const ev of events) {
    const start = ymd(ev.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
    const endStr = ev.endDate && ymd(ev.endDate) >= start ? ymd(ev.endDate) : start;
    const [y, m, d] = endStr.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const dtend = next.toISOString().slice(0, 10).replace(/-/g, '');
    const desc = [];
    if (ev.private) desc.push('[LEADERSHIP]');
    if (ev.type) desc.push(`Category: ${ev.type}`);
    if (ev.time) desc.push(`Time: ${ev.time}`);
    if (ev.description) desc.push(ev.description);
    lines.push('BEGIN:VEVENT');
    lines.push(icsFold(`UID:${uidPrefix}${ev.id}@${host}`));
    lines.push(`DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`);
    lines.push(`DTEND;VALUE=DATE:${dtend}`);
    lines.push(icsFold(`SUMMARY:${ev.private ? '\uD83D\uDD12 ' : ''}${icsEsc(ev.title)}`));
    if (ev.location) lines.push(icsFold(`LOCATION:${icsEsc(ev.location)}`));
    if (desc.length) lines.push(icsFold(`DESCRIPTION:${icsEsc(desc.join(' | '))}`));
    if (ev.type) lines.push(icsFold(`CATEGORIES:${icsEsc(ev.type)}`));
    if (url) lines.push(icsFold(`URL:${url}`));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function rowToEvent(r) {
  return {
    id: r.id, title: r.title || '', date: r.date, endDate: r.end_date, type: r.type,
    location: r.location, time: r.time, description: r.description,
  };
}
