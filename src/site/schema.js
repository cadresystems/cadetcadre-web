// School public site: the data model for the site builder.
//
// A site (school_sites.draft / .published) is:
//   {
//     version: 1,
//     info:  { unitName, schoolName, branch, motto, logo, address, city, email, phone,
//              socials: { instagram, facebook, youtube, x, tiktok } },
//     theme: { accent },                  // site accent color (default brass)
//     pages: [ { id, template, slug, title, nav, sections: [section...] } ],
//     setup: { done: [stepId...] },       // setup-guide progress
//   }
// A section is { id, type, hidden, style: { tone, bg, accent }, props: {...} }.
//
// Text may use {unit}, {school} and {branch}; they are filled from `info`
// when the site renders, so the ready-made pages read right for any school.

import { DEFAULT_LEADERSHIP_POSITIONS, LEADERSHIP_POSITIONS } from './leadership';

export const SITE_VERSION = 1;

export const BRANCHES = {
  army: 'Army JROTC',
  air_force: 'Air Force JROTC',
  navy: 'Navy JROTC',
  marine_corps: 'Marine Corps JROTC',
};

// Section backgrounds. "custom" uses style.bg.
export const TONES = [
  { id: 'light', label: 'Light' },
  { id: 'white', label: 'White' },
  { id: 'navy', label: 'Navy' },
  { id: 'accent', label: 'Accent color' },
  { id: 'custom', label: 'Custom color' },
];

export const DEFAULT_ACCENT = '#C9A84C';

// Live blocks: content that fills itself from the portal.
export const LIVE_SOURCES = {
  calendar:          { label: 'Full calendar' },
  announcements:     { label: 'All announcements' },
  leadership:        { label: 'Leadership and staff' },
  photos:            { label: 'Photo albums' },
  documents:         { label: 'Documents and regulations' },
  newsletters:       { label: 'Newsletters' },
  teams:             { label: 'Teams' },
  'cadet-info':      { label: 'Cadet information (creed, ranks)' },
  'promotion-board': { label: 'Promotion board study guide' },
  uniform:           { label: 'Uniform guide' },
  'upcoming-events': { label: 'Next upcoming events (short list)' },
  'latest-news':     { label: 'Latest announcements (short list)' },
};

// ── Section types ────────────────────────────────────────────────────────────
// fields drive the editor form. Photos take an optional description for
// screen readers (alt text); without one the caption, then a generic label
// such as "Photo 2 of 6", is read instead (photoAlt in Sections.jsx).
// fields drive the editor form. Kinds: text, textarea, image, link, select,
// number, toggle, list (with its own fields).
export const SECTION_TYPES = {
  hero: {
    label: 'Banner',
    hint: 'Big title at the top of a page, with an optional photo and buttons.',
    tone: 'navy',
    fields: [
      { key: 'eyebrow', label: 'Small line above the title', kind: 'text' },
      { key: 'title', label: 'Title', kind: 'text' },
      { key: 'subtitle', label: 'Text under the title', kind: 'textarea' },
      { key: 'image', label: 'Background photo', kind: 'image' },
      { key: 'size', label: 'Height', kind: 'select', options: [['large', 'Large'], ['small', 'Small']] },
      { key: 'buttons', label: 'Buttons', kind: 'list', max: 2, item: [
        { key: 'label', label: 'Label', kind: 'text' },
        { key: 'link', label: 'Link', kind: 'link' },
      ] },
    ],
    props: { eyebrow: '', title: 'Page title', subtitle: '', image: '', size: 'small', buttons: [] },
  },
  text: {
    label: 'Text',
    hint: 'A heading and paragraphs.',
    tone: 'white',
    fields: [
      { key: 'eyebrow', label: 'Small line above the heading', kind: 'text' },
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'body', label: 'Text (blank line = new paragraph)', kind: 'textarea' },
      { key: 'align', label: 'Alignment', kind: 'select', options: [['left', 'Left'], ['center', 'Center']] },
    ],
    props: { eyebrow: '', heading: 'Heading', body: 'Write something here.', align: 'left' },
  },
  imageText: {
    label: 'Photo and text',
    hint: 'A photo beside a heading and text.',
    tone: 'white',
    fields: [
      { key: 'eyebrow', label: 'Small line above the heading', kind: 'text' },
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'body', label: 'Text', kind: 'textarea' },
      { key: 'image', label: 'Photo', kind: 'image' },
      { key: 'imageAlt', label: 'Photo description for screen readers (optional)', kind: 'text' },
      { key: 'imageSide', label: 'Photo side', kind: 'select', options: [['right', 'Right'], ['left', 'Left']] },
      { key: 'button', label: 'Button label', kind: 'text' },
      { key: 'link', label: 'Button link', kind: 'link' },
    ],
    props: { eyebrow: '', heading: 'Heading', body: 'Write something here.', image: '', imageAlt: '', imageSide: 'right', button: '', link: '' },
  },
  cards: {
    label: 'Cards',
    hint: 'A row of short cards: values, programs, quick links.',
    tone: 'light',
    fields: [
      { key: 'eyebrow', label: 'Small line above the heading', kind: 'text' },
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'intro', label: 'Intro', kind: 'textarea' },
      { key: 'items', label: 'Cards', kind: 'list', max: 8, item: [
        { key: 'title', label: 'Title', kind: 'text' },
        { key: 'text', label: 'Text', kind: 'textarea' },
        { key: 'link', label: 'Link (optional)', kind: 'link' },
      ] },
    ],
    props: { eyebrow: '', heading: 'Heading', intro: '', items: [{ title: 'Card', text: 'Text', link: '' }] },
  },
  stats: {
    label: 'Numbers',
    hint: 'Big numbers with labels: cadets, years, awards.',
    tone: 'navy',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
      { key: 'items', label: 'Numbers', kind: 'list', max: 4, item: [
        { key: 'value', label: 'Number', kind: 'text' },
        { key: 'label', label: 'Label', kind: 'text' },
      ] },
    ],
    props: { heading: '', items: [{ value: '100+', label: 'Cadets' }] },
  },
  steps: {
    label: 'Steps',
    hint: 'Numbered steps, like how to join.',
    tone: 'white',
    fields: [
      { key: 'eyebrow', label: 'Small line above the heading', kind: 'text' },
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'items', label: 'Steps', kind: 'list', max: 6, item: [
        { key: 'title', label: 'Title', kind: 'text' },
        { key: 'text', label: 'Text', kind: 'textarea' },
      ] },
    ],
    props: { eyebrow: '', heading: 'How it works', items: [{ title: 'Step', text: 'Text' }] },
  },
  faq: {
    label: 'Questions',
    hint: 'Common questions with answers that open on click.',
    tone: 'light',
    fields: [
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'items', label: 'Questions', kind: 'list', max: 12, item: [
        { key: 'q', label: 'Question', kind: 'text' },
        { key: 'a', label: 'Answer', kind: 'textarea' },
      ] },
    ],
    props: { heading: 'Questions', items: [{ q: 'Question?', a: 'Answer.' }] },
  },
  gallery: {
    label: 'Photo strip',
    hint: 'A grid of photos with captions.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'images', label: 'Photos', kind: 'list', max: 12, item: [
        { key: 'url', label: 'Photo', kind: 'image' },
        { key: 'caption', label: 'Caption', kind: 'text' },
        { key: 'alt', label: 'Photo description for screen readers (optional)', kind: 'text' },
      ] },
    ],
    props: { heading: 'Photos', images: [] },
  },
  cta: {
    label: 'Call to action',
    hint: 'A short message with one button.',
    tone: 'accent',
    fields: [
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'body', label: 'Text', kind: 'textarea' },
      { key: 'button', label: 'Button label', kind: 'text' },
      { key: 'link', label: 'Button link', kind: 'link' },
    ],
    props: { heading: 'Ready to lead?', body: '', button: 'How to join', link: '/how-to-join' },
  },
  contact: {
    label: 'Contact and location',
    hint: 'Address, email and phone from School info, with a map.',
    tone: 'light',
    fields: [
      { key: 'heading', label: 'Heading', kind: 'text' },
      { key: 'body', label: 'Text', kind: 'textarea' },
      { key: 'map', label: 'Show a map', kind: 'toggle' },
    ],
    props: { heading: 'Contact us', body: '', map: true },
  },
  image: {
    label: 'Image',
    hint: 'One photo, with an optional caption and link.',
    tone: 'white',
    fields: [
      { key: 'image', label: 'Photo', kind: 'image' },
      { key: 'caption', label: 'Caption', kind: 'text' },
      { key: 'alt', label: 'Photo description for screen readers (optional)', kind: 'text' },
      { key: 'width', label: 'Width', kind: 'select', options: [['wide', 'Wide'], ['full', 'Full width'], ['narrow', 'Narrow']] },
      { key: 'link', label: 'Link when clicked (optional)', kind: 'link' },
    ],
    props: { image: '', caption: '', alt: '', width: 'wide', link: '' },
  },
  carousel: {
    label: 'Image carousel',
    hint: 'Photos that slide one at a time.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
      { key: 'images', label: 'Photos', kind: 'list', max: 15, item: [
        { key: 'url', label: 'Photo', kind: 'image' },
        { key: 'caption', label: 'Caption', kind: 'text' },
        { key: 'alt', label: 'Photo description for screen readers (optional)', kind: 'text' },
      ] },
      { key: 'auto', label: 'Slide on its own', kind: 'toggle' },
    ],
    props: { heading: '', images: [], auto: true },
  },
  video: {
    label: 'YouTube',
    hint: 'A YouTube video.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
      { key: 'url', label: 'YouTube link', kind: 'text', placeholder: 'https://www.youtube.com/watch?v=…' },
      { key: 'caption', label: 'Caption', kind: 'text' },
    ],
    props: { heading: '', url: '', caption: '' },
  },
  button: {
    label: 'Button',
    hint: 'One button that links to a page or website.',
    tone: 'white',
    fields: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'link', label: 'Link', kind: 'link' },
      { key: 'align', label: 'Position', kind: 'select', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
      { key: 'look', label: 'Look', kind: 'select', options: [['accent', 'Site color'], ['navy', 'Navy'], ['outline', 'Outline']] },
    ],
    props: { label: 'Learn more', link: '/about', align: 'center', look: 'accent' },
  },
  divider: {
    label: 'Divider',
    hint: 'A thin line between sections.',
    tone: 'white',
    fields: [],
    props: {},
  },
  spacer: {
    label: 'Spacer',
    hint: 'Empty space between sections.',
    tone: 'white',
    fields: [
      { key: 'size', label: 'Height', kind: 'select', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
    ],
    props: { size: 'medium' },
  },
  embed: {
    label: 'Embed',
    hint: 'Google Calendar, Docs, Slides, Sheets, Forms, Maps, YouTube or Canva: paste its link or embed code.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
      { key: 'url', label: 'Link or embed code', kind: 'textarea' },
      { key: 'height', label: 'Height', kind: 'select', options: [['medium', 'Medium'], ['small', 'Small'], ['large', 'Large']] },
    ],
    props: { heading: '', url: '', height: 'medium' },
  },
  map: {
    label: 'Map',
    hint: 'A Google map of any place.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
      { key: 'place', label: 'Place or address (blank = your school address)', kind: 'text' },
    ],
    props: { heading: '', place: '' },
  },
  socials: {
    label: 'Social links',
    hint: 'Icons for your Instagram, Facebook, YouTube and more, from School info.',
    tone: 'white',
    fields: [
      { key: 'heading', label: 'Heading (optional)', kind: 'text' },
    ],
    props: { heading: 'Follow us' },
  },
  live: {
    label: 'Live block',
    hint: 'Fills itself from the portal: calendar, announcements, leadership and more.',
    tone: 'light',
    fields: [
      { key: 'source', label: 'Show', kind: 'select', options: Object.entries(LIVE_SOURCES).map(([k, v]) => [k, v.label]) },
      { key: 'heading', label: 'Heading', kind: 'text', showIf: { source: ['upcoming-events', 'latest-news'] } },
      // Leadership fills itself from the roster and the instructor accounts.
      { key: 'positions', label: 'Positions to show', kind: 'checks', showIf: { source: ['leadership'] },
        options: LEADERSHIP_POSITIONS.map(p => [p.slot, p.label]), defaults: DEFAULT_LEADERSHIP_POSITIONS,
        help: 'Names, ranks and photos come from the roster. Each cadet\'s photo release (set by the S1 in Personnel Hub) decides whether their photo and name show.' },
      { key: 'instructors', label: 'Instructors without an account', kind: 'list', showIf: { source: ['leadership'] },
        help: 'Instructors with a CadetCadre account show on their own. Add one here only if they don\'t have an account.',
        item: [
          { key: 'name', label: 'Name (with rank)', kind: 'text', placeholder: 'LTC Jane Smith' },
          { key: 'title', label: 'Title', kind: 'select', options: [['SAI', 'Senior Army Instructor'], ['AI', 'Army Instructor']] },
          { key: 'photo', label: 'Photo (optional)', kind: 'image' },
        ] },
    ],
    props: { source: 'upcoming-events', heading: '' },
  },
};

let idCounter = 0;
export const newId = (prefix = 's') =>
  `${prefix}${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function makeSection(type, props = {}, style = {}) {
  const def = SECTION_TYPES[type];
  return {
    id: newId('s'),
    type,
    hidden: false,
    style: { tone: def.tone, ...style },
    props: { ...structuredClone(def.props), ...props },
  };
}

const live = (source) => [makeSection('live', { source })];

// ── Page library ─────────────────────────────────────────────────────────────
// Each template makes a ready-made page. `fixedSlug` pages keep their address
// (the portal and old links point at them).
export const PAGE_TEMPLATES = {
  home: {
    label: 'Home', slug: '/', fixedSlug: true, hint: 'The front page.',
    sections: () => [
      makeSection('hero', {
        eyebrow: '{school}', title: '{unit}', size: 'large',
        subtitle: 'Leadership, discipline and service. Building better citizens, one cadet at a time.',
        buttons: [{ label: 'How to join', link: '/how-to-join' }, { label: 'About us', link: '/about' }],
      }),
      makeSection('stats', { heading: '', items: [
        { value: '1', label: 'Battalion' }, { value: '4', label: 'Years of leadership training' },
        { value: '0', label: 'Military obligation' },
      ] }),
      makeSection('cards', {
        eyebrow: 'What we build', heading: 'The JROTC mission',
        intro: 'To motivate young people to be better citizens.',
        items: [
          { title: 'Character', text: 'Integrity, ethics and personal responsibility that last a lifetime.', link: '' },
          { title: 'Leadership', text: 'Cadets lead cadets, learning to set the example and motivate others.', link: '' },
          { title: 'Citizenship', text: 'Service to the school and the community.', link: '' },
          { title: 'Academics', text: 'High standards in the classroom, in fitness and toward graduation.', link: '' },
        ],
      }),
      makeSection('live', { source: 'upcoming-events', heading: 'Coming up' }, { tone: 'white' }),
      makeSection('cta', { heading: 'Ready to lead?', body: 'Sign up for JROTC during course registration. No experience and no military obligation.', button: 'How to join', link: '/how-to-join' }),
    ],
  },
  about: {
    label: 'About', slug: '/about', hint: 'Who you are and what JROTC is.',
    sections: () => [
      makeSection('hero', { eyebrow: 'About', title: '{unit}', subtitle: 'The {branch} program at {school}.' }),
      makeSection('text', {
        eyebrow: 'Our mission', heading: 'To motivate young people to be better citizens',
        body: 'JROTC is a high school elective that teaches leadership, personal responsibility and the value of community service, with no military obligation.\n\nCadets learn by doing: planning events, leading their peers and representing their school.',
      }),
      makeSection('imageText', {
        eyebrow: 'Student-led', heading: 'Cadets run the unit',
        body: 'Senior cadets hold the leadership positions. They manage daily operations, plan events and mentor younger cadets, under the guidance of the instructors.',
      }, { tone: 'light' }),
      makeSection('cards', {
        eyebrow: 'Our values', heading: 'What we stand for', items: [
          { title: 'Character', text: 'Lifelong habits of integrity and responsibility.', link: '' },
          { title: 'Leadership', text: 'Leading by example and motivating others.', link: '' },
          { title: 'Citizenship', text: 'Active, informed members of the community.', link: '' },
          { title: 'Excellence', text: 'High standards in academics and fitness.', link: '' },
        ],
      }, { tone: 'white' }),
      makeSection('cta', { heading: 'Ready to lead?', body: 'Join the class next semester.', button: 'How to join', link: '/how-to-join' }),
    ],
  },
  join: {
    label: 'How to Join', slug: '/how-to-join', hint: 'Steps, questions and who to contact.',
    sections: () => [
      makeSection('hero', { eyebrow: 'Join', title: 'How to join', subtitle: 'No prior experience, no cost and no military obligation.' }),
      makeSection('steps', { eyebrow: 'Getting started', heading: 'Four steps', items: [
        { title: 'Pick JROTC at registration', text: 'Choose JROTC (LET 1) as an elective with your school counselor.' },
        { title: 'Meet the instructors', text: 'Stop by the JROTC classroom or come to an open house.' },
        { title: 'Get your uniform', text: 'Uniforms are issued at no cost once you are enrolled.' },
        { title: 'Create your cadet account', text: 'Your instructor gives you a unit code to sign up for the cadet portal.' },
      ] }),
      makeSection('faq', { heading: 'Questions', items: [
        { q: 'Do I have to join the military?', a: 'No. JROTC has no military obligation.' },
        { q: 'Does it cost anything?', a: 'No. Uniforms and materials are provided.' },
        { q: 'Can I join after freshman year?', a: 'Yes. Students in any grade can enroll.' },
        { q: 'What do cadets do after school?', a: 'Teams like drill, color guard and raiders, plus service projects and events.' },
      ] }),
      makeSection('contact', { heading: 'Questions? Contact us', body: 'Reach out to the JROTC instructors.' }, { tone: 'white' }),
    ],
  },
  calendar:          { label: 'Calendar', slug: '/events', fixedSlug: true, live: true, hint: 'Events from the portal calendar.', sections: () => live('calendar') },
  announcements:     { label: 'Announcements', slug: '/announcements', fixedSlug: true, live: true, hint: 'Public announcements from the portal.', sections: () => live('announcements') },
  leadership:        { label: 'Leadership', slug: '/leadership', fixedSlug: true, live: true, hint: 'Command staff and instructors.', sections: () => live('leadership') },
  photos:            { label: 'Photos', slug: '/photos', fixedSlug: true, live: true, hint: 'Photo albums.', sections: () => live('photos') },
  documents:         { label: 'Documents', slug: '/documents', fixedSlug: true, live: true, hint: 'Regulations and forms.', sections: () => live('documents') },
  newsletters:       { label: 'Newsletters', slug: '/newsletter', fixedSlug: true, live: true, hint: 'Published newsletters.', sections: () => live('newsletters') },
  teams:             { label: 'Teams', slug: '/teams', fixedSlug: true, live: true, hint: 'Drill, color guard, raiders and more.', sections: () => live('teams') },
  'cadet-info':      { label: 'Cadet Info', slug: '/cadet-info', fixedSlug: true, live: true, hint: 'Creed, ranks and general information.', sections: () => live('cadet-info') },
  'promotion-board': { label: 'Promotion Board', slug: '/promotion-board', fixedSlug: true, live: true, hint: 'Study guide by rank.', sections: () => live('promotion-board') },
  uniform:           { label: 'Uniform Guide', slug: '/cadet-info/uniform', fixedSlug: true, live: true, hint: 'How to wear the uniform.', sections: () => live('uniform') },
  quizzes: {
    label: 'Quizzes', slug: '/quizzes', hint: 'Study quizzes and self-assessments.',
    sections: () => [
      makeSection('hero', { eyebrow: 'Study', title: 'Quizzes', subtitle: 'Practice for boards and learn more about yourself.' }),
      makeSection('cards', { heading: 'Pick a quiz', items: [
        { title: 'Promotion board study', text: 'Flashcards, quizzes and fill-in-the-blank.', link: '/knowledge-quiz' },
        { title: 'Mindset self-assessment', text: 'How your thinking supports growth and resilience.', link: '/mindset-quiz' },
      ] }, { tone: 'white' }),
    ],
  },
  custom: {
    label: 'Blank page', slug: '/page', hint: 'Start from a banner and one text section.',
    sections: () => [
      makeSection('hero', { title: 'New page' }),
      makeSection('text', { heading: 'Heading', body: 'Write something here.' }),
    ],
  },
};

export const DEFAULT_PAGES = ['home', 'about', 'join', 'calendar', 'announcements', 'leadership', 'photos'];

export function makePage(template, overrides = {}) {
  const t = PAGE_TEMPLATES[template] || PAGE_TEMPLATES.custom;
  return {
    id: newId('p'),
    template,
    slug: t.slug,
    title: t.label,
    nav: template !== 'home',
    sections: t.sections(),
    ...overrides,
  };
}

// The ready-made site a school starts with.
export function defaultSite(school = {}) {
  const branch = school.branch || 'army';
  return {
    version: SITE_VERSION,
    info: {
      unitName: school.short_name ? `${school.short_name} JROTC` : `${school.name || 'Our'} JROTC`,
      schoolName: school.name || '',
      branch,
      motto: '',
      logo: '',
      address: '', city: '', email: '', phone: '',
      socials: { instagram: '', facebook: '', youtube: '', x: '', tiktok: '' },
    },
    theme: { accent: DEFAULT_ACCENT },
    pages: DEFAULT_PAGES.map(t => makePage(t)),
    setup: { done: [] },
  };
}

// Fill gaps so older or partial saves still render.
export function normalizeSite(site, school) {
  const base = defaultSite(school);
  if (!site || !Array.isArray(site.pages) || site.pages.length === 0) return base;
  return {
    ...base,
    ...site,
    info: { ...base.info, ...(site.info || {}), socials: { ...base.info.socials, ...(site.info?.socials || {}) } },
    theme: { ...base.theme, ...(site.theme || {}) },
    setup: { ...base.setup, ...(site.setup || {}) },
  };
}

// {unit}, {school}, {branch} -> the school's own words.
export function fillText(text, info) {
  if (!text) return text;
  return String(text)
    .replaceAll('{unit}', info?.unitName || '')
    .replaceAll('{school}', info?.schoolName || '')
    .replaceAll('{branch}', BRANCHES[info?.branch] || 'JROTC');
}

// A page address: lower case, dashes, leading slash.
export function cleanSlug(s) {
  const body = String(s || '').toLowerCase().trim()
    .replace(/[^a-z0-9/-]+/g, '-').replace(/-+/g, '-').replace(/\/+/g, '/')
    .replace(/^[-/]+|[-/]+$/g, '');
  return body ? `/${body}` : '/';
}

// Addresses the site keeps for itself (portal, legal pages, quiz pages).
export const RESERVED_PATHS = ['/admin', '/privacy', '/terms', '/commander', '/recommend',
  '/knowledge-quiz', '/mindset-quiz', '/cadet-info/winning-colors', '/uniform-requests'];

// Winning Colors is another company's registered trademark, so the page
// (src/pages/WinningColors.jsx) is off until we have written permission.
// To bring it back: empty this list, add its route in SchoolSite.jsx and its
// card to the quizzes template above.
const HIDDEN_LINKS = ['/cadet-info/winning-colors'];

// Cards already saved on a school's site that point to a hidden page.
export const isHiddenLink = (link) => HIDDEN_LINKS.some(h => String(link || '').toLowerCase().replace(/[/?#]+$/, '').endsWith(h));

// ── Embeds ───────────────────────────────────────────────────────────────────
// Sites a school may embed. Anything else is refused so a page can't frame
// an arbitrary website. Keep in step with frame-src in public/_headers.
export const EMBED_HOSTS = [
  'www.youtube-nocookie.com', 'www.youtube.com', 'player.vimeo.com',
  'calendar.google.com', 'docs.google.com', 'drive.google.com', 'www.google.com', 'maps.google.com',
  'www.canva.com', 'forms.office.com',
];

// A YouTube link (watch, youtu.be, shorts, embed) -> its privacy-friendly player URL.
export function youtubeEmbed(url) {
  const s = String(url || '').trim();
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(s);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : '';
}

// A pasted link or <iframe> code -> a safe embed URL, or '' if not allowed.
export function embedUrl(raw) {
  let s = String(raw || '').trim();
  const tag = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(s);
  if (tag) s = tag[1].replaceAll('&amp;', '&');
  const yt = youtubeEmbed(s);
  if (yt) return yt;
  let u;
  try { u = new URL(s); } catch { return ''; }
  if (u.protocol !== 'https:' || !EMBED_HOSTS.includes(u.hostname)) return '';
  if (u.hostname === 'docs.google.com') {
    // Turn an edit link into its read-only view.
    const m = /^\/(document|spreadsheets|presentation|forms)\/d\/(e\/)?([\w-]+)/.exec(u.pathname);
    if (m) {
      const [, kind, pub, id] = m;
      const root = `https://docs.google.com/${kind}/d/${pub || ''}${id}`;
      if (kind === 'forms') return `${root}/viewform?embedded=true`;
      if (kind === 'presentation') return pub ? `${root}/embed` : `${root}/embed?start=false&loop=false`;
      return pub ? `${root}/pubhtml?widget=true&headers=false` : `${root}/preview`;
    }
  }
  if (u.hostname === 'drive.google.com') {
    const m = /^\/file\/d\/([\w-]+)/.exec(u.pathname);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  if (u.hostname === 'calendar.google.com' && !u.pathname.startsWith('/calendar/embed')) {
    const cid = u.searchParams.get('cid') || u.searchParams.get('src');
    if (cid) return `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(cid)}`;
  }
  if ((u.hostname === 'www.google.com' || u.hostname === 'maps.google.com') && !/^\/maps/.test(u.pathname)) return '';
  return u.toString();
}

export const mapEmbed = (place) => (place ? `https://www.google.com/maps?q=${encodeURIComponent(place)}&output=embed` : '');

// Set a value at a path like 'items.2.title', copying along the way.
export function setIn(obj, path, value) {
  const [head, ...rest] = String(path).split('.');
  const isIndex = /^\d+$/.test(head);
  const base = Array.isArray(obj) ? obj.slice() : isIndex ? [] : { ...(obj || {}) };
  const key = isIndex ? Number(head) : head;
  base[key] = rest.length ? setIn(base[key], rest.join('.'), value) : value;
  return base;
}
