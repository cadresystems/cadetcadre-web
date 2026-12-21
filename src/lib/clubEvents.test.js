import { describe, it, expect } from 'vitest';
import { eventTimes, isLive } from './clubEvents';

describe('eventTimes', () => {
  it('turns a date and local times into timestamps', () => {
    const r = eventTimes({ date: '2027-01-12', startTime: '15:00', endTime: '16:30', allDay: false });
    expect(new Date(r.ends_at) - new Date(r.starts_at)).toBe(90 * 60e3);
    expect(r.all_day).toBe(false);
  });
  it('rolls an end time before the start into the next day', () => {
    const r = eventTimes({ date: '2027-01-12', startTime: '22:00', endTime: '01:00' });
    expect(new Date(r.ends_at) - new Date(r.starts_at)).toBe(3 * 3600e3);
  });
  it('drops times for all-day events', () => {
    const r = eventTimes({ date: '2027-01-12', startTime: '15:00', endTime: '16:00', allDay: true });
    expect(r.ends_at).toBeNull();
    expect(new Date(r.starts_at).getHours()).toBe(0);
  });
});

describe('isLive', () => {
  const start = Date.parse('2027-01-12T15:00:00Z');
  const ev = { starts_at: new Date(start).toISOString(), ends_at: new Date(start + 3600e3).toISOString() };
  it('opens an hour before and closes at the end', () => {
    expect(isLive(ev, start - 61 * 60e3)).toBe(false);
    expect(isLive(ev, start - 30 * 60e3)).toBe(true);
    expect(isLive(ev, start + 3600e3)).toBe(true);
    expect(isLive(ev, start + 3601e3)).toBe(false);
  });
  it('gives events without an end four hours', () => {
    expect(isLive({ starts_at: ev.starts_at }, start + 3.5 * 3600e3)).toBe(true);
  });
});
