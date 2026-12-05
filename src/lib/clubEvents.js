// src/lib/clubEvents.js
// Shared bits of the club calendar (src/pages/ClubEvents.jsx).

export const KINDS = [
  ['meeting', 'Meeting'], ['event', 'Event'], ['service', 'Service'],
  ['social', 'Social'], ['fundraiser', 'Fundraiser'], ['other', 'Other'],
];
export const KIND_LABEL = Object.fromEntries(KINDS);

export const STATUSES = [
  ['present', 'Present', 'bg-emerald-500 text-white'],
  ['late', 'Late', 'bg-yellow-500 text-slate-950'],
  ['excused', 'Excused', 'bg-sky-500 text-white'],
  ['absent', 'Absent', 'bg-red-500 text-white'],
];
export const STATUS_STYLE = Object.fromEntries(STATUSES.map(([k, , c]) => [k, c]));
export const STATUS_LABEL = Object.fromEntries(STATUSES.map(([k, l]) => [k, l]));

// Dates are local time in the browser.

const pad = (n) => String(n).padStart(2, '0');
export const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// Form values -> row values.
export function eventTimes({ date, startTime, endTime, allDay }) {
  if (!date) return null;
  const starts = new Date(`${date}T${allDay || !startTime ? '00:00' : startTime}`);
  let ends = null;
  if (!allDay && endTime) {
    ends = new Date(`${date}T${endTime}`);
    if (ends < starts) ends.setDate(ends.getDate() + 1);  // runs past midnight
  }
  return { starts_at: starts.toISOString(), ends_at: ends ? ends.toISOString() : null, all_day: !!allDay };
}

// Is the event happening around now (an hour before start to its end, or 4 hours if no end)?
export function isLive(ev, now = Date.now()) {
  const s = new Date(ev.starts_at).getTime();
  const e = ev.ends_at ? new Date(ev.ends_at).getTime()
    : ev.all_day ? s + 24 * 3600e3 : s + 4 * 3600e3;
  return now >= s - 3600e3 && now <= e;
}

