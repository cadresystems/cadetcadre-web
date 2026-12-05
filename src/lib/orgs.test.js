import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));
vi.mock('./db', () => ({ live: () => () => {} }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({}) }));

const { hoursRules, hoursYearStart, eventsRules } = await import('./orgs');

describe('hoursRules', () => {
  it('keeps the JROTC defaults (command 45+ log, staff 70+ review)', () => {
    expect(hoursRules({ template: 'jrotc', settings: {} })).toEqual({
      required: null, yearStart: '08-01', submitLevel: 45, approveLevel: 70,
    });
  });
  it('lets every club member log hours by default', () => {
    expect(hoursRules({ template: 'club', settings: {} }).submitLevel).toBe(1);
  });
  it('reads an organization\'s own rules', () => {
    const r = hoursRules({ template: 'club', settings: { service_hours: { required: 20, approve_level: 100, year_start: '01-01' } } });
    expect(r).toMatchObject({ required: 20, approveLevel: 100, yearStart: '01-01' });
  });
});

describe('hoursYearStart', () => {
  it('is never in the future', () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(hoursYearStart('08-01') <= today).toBe(true);
    expect(hoursYearStart('12-31') <= today).toBe(true);
  });
});

describe('eventsRules', () => {
  it('lets officers (70+) manage the calendar by default', () => {
    expect(eventsRules({ template: 'club', settings: {} })).toEqual({ manageLevel: 70 });
  });
  it('reads a club\'s own manage level', () => {
    expect(eventsRules({ settings: { events: { manage_level: 80 } } }).manageLevel).toBe(80);
  });
});
