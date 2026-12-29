import { describe, it, expect } from 'vitest';
import {
  cleanSlug, defaultSite, embedUrl, fillText, isHiddenLink, makePage, normalizeSite, PAGE_TEMPLATES, SECTION_TYPES, setIn, youtubeEmbed,
} from './schema';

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

describe('embeds', () => {
  it('turns YouTube links into the privacy-friendly player', () => {
    for (const url of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?t=3', 'https://youtube.com/shorts/dQw4w9WgXcQ']) {
      expect(youtubeEmbed(url)).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    }
    expect(youtubeEmbed('https://example.com/watch?v=dQw4w9WgXcQ')).toBe('');
  });
  it('turns Google edit links into read-only views', () => {
    expect(embedUrl('https://docs.google.com/document/d/abc_123/edit?usp=sharing')).toBe('https://docs.google.com/document/d/abc_123/preview');
    expect(embedUrl('https://docs.google.com/presentation/d/abc/edit')).toBe('https://docs.google.com/presentation/d/abc/embed?start=false&loop=false');
    expect(embedUrl('https://docs.google.com/forms/d/e/1FAIpQL/viewform')).toBe('https://docs.google.com/forms/d/e/1FAIpQL/viewform?embedded=true');
    expect(embedUrl('https://drive.google.com/file/d/xyz/view')).toBe('https://drive.google.com/file/d/xyz/preview');
  });
  it('reads the src out of pasted embed code', () => {
    expect(embedUrl('<iframe src="https://calendar.google.com/calendar/embed?src=a%40b.com&amp;ctz=America%2FNew_York" width="800"></iframe>'))
      .toBe('https://calendar.google.com/calendar/embed?src=a%40b.com&ctz=America%2FNew_York');
  });
  it('refuses sites that are not on the list, and plain http', () => {
    expect(embedUrl('https://evil.example.com/page')).toBe('');
    expect(embedUrl('http://docs.google.com/document/d/abc/preview')).toBe('');
    expect(embedUrl('javascript:alert(1)')).toBe('');
    expect(embedUrl('https://www.google.com/search?q=x')).toBe('');
  });
});

describe('setIn', () => {
  it('sets nested list values without changing the original', () => {
    const props = { title: 'A', items: [{ title: 'x' }, { title: 'y' }] };
    const next = setIn(props, 'items.1.title', 'z');
    expect(next.items[1].title).toBe('z');
    expect(props.items[1].title).toBe('y');
    expect(next.items[0]).toBe(props.items[0]);
  });
});

describe('hidden pages', () => {
  it('drops links to Winning Colors, saved or in a template', () => {
    for (const l of ['/cadet-info/winning-colors', '/cadet-info/winning-colors/', 'https://pbhs.cadetcadre.com/cadet-info/winning-colors']) {
      expect(isHiddenLink(l)).toBe(true);
    }
    for (const l of ['/mindset-quiz', '/cadet-info', '', undefined]) expect(isHiddenLink(l)).toBe(false);
    expect(JSON.stringify(Object.values(PAGE_TEMPLATES).map(t => t.sections()))).not.toMatch(/winning/i);
  });
});
