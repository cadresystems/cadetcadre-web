import { describe, it, expect } from 'vitest';
import { cleanSlug, defaultSite, fillText, makePage, normalizeSite, PAGE_TEMPLATES, SECTION_TYPES } from './schema';

describe('site schema', () => {
  it('builds a ready-made site from the school record', () => {
    const s = defaultSite({ name: 'Riverside High School', short_name: 'Riverside', branch: 'navy' });
    expect(s.info.unitName).toBe('Riverside JROTC');
    expect(s.pages[0].slug).toBe('/');
    expect(s.pages.map(p => p.template)).toContain('calendar');
    expect(new Set(s.pages.flatMap(p => p.sections.map(x => x.id))).size)
      .toBe(s.pages.flatMap(p => p.sections).length);
  });

  it('every template makes known section types', () => {
    for (const t of Object.keys(PAGE_TEMPLATES)) {
      for (const sec of makePage(t).sections) expect(SECTION_TYPES[sec.type]).toBeTruthy();
    }
  });

  it('fills {unit}, {school} and {branch}', () => {
    expect(fillText('{unit} at {school}, {branch}', { unitName: 'Eagle Bn', schoolName: 'Lake HS', branch: 'air_force' }))
      .toBe('Eagle Bn at Lake HS, Air Force JROTC');
  });

  it('cleans page addresses', () => {
    expect(cleanSlug(' Our Teams! ')).toBe('/our-teams');
    expect(cleanSlug('//a//b/')).toBe('/a/b');
    expect(cleanSlug('')).toBe('/');
  });

  it('keeps saved pages and fills missing info', () => {
    const saved = { pages: [makePage('home')], info: { unitName: 'X' } };
    const n = normalizeSite(saved, { name: 'S' });
    expect(n.pages).toHaveLength(1);
    expect(n.info.unitName).toBe('X');
    expect(n.info.socials.instagram).toBe('');
    expect(normalizeSite(null, { name: 'S' }).pages.length).toBeGreaterThan(1);
  });
});
