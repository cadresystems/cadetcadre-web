// The cards in the home page's fan, in order, and the page each one opens
// (/features/<slug>, pages/FeaturePage.jsx). Say only what the portal really
// does: check docs/ and the portal pages before changing a claim. Mockups are
// in sites/lib/mockups.js. A new one also needs a line in public/sitemap.xml.
//   steps  how it works, in order     who  what each person does or sees
//   facts  short points for the "Good to know" list

export const FEATURES = [
  {
    slug: 'uniforms', mockup: 'uniforms', tone: 't-steel', label: 'Uniforms and supply',
    title: 'Know who needs what, and what was issued',
    lead: 'Cadets’ sizes, uniform requests and supply orders sit in one place, so S4 works from a list instead of a pile of notes.',
    steps: [
      ['Someone asks for an item', 'Pick the cadet, the item and the size. The request goes straight to supply.'],
      ['S4 decides', 'Battalion supply sees every open request and approves the ones it can fill. The person who asked gets an email.'],
      ['It gets marked received', 'When the cadet has the item, the request is closed and leaves the open list.'],
    ],
    who: [
      ['Cadets', 'Check where their own requests stand.'],
      ['Company supply', 'Sends requests for the company and keeps an eye on them.'],
      ['S4, Logistics', 'Runs the battalion list, the sizes on file and supply orders.'],
    ],
    facts: ['Uniform parts, PT gear, rank, ribbons, medals and arcs', 'Every cadet’s sizes stay on file', 'Includes a checklist to get ready for inspection (AFI)'],
  },
  {
    slug: 'awards', mockup: 'awards', tone: 't-brass', label: 'Ribbons and awards',
    title: 'No ribbon gets forgotten',
    lead: 'See what every cadet has earned, what they were recommended for and what still has to be handed out.',
    steps: [
      ['Recommend a cadet', 'Choose the cadet and the ribbon, then write why they earned it.'],
      ['Staff review it', 'Each recommendation is read by battalion staff before the award is made.'],
      ['Hand it over', 'Supply marks the ribbon issued, and it shows on the cadet’s own rack.'],
    ],
    who: [
      ['Cadets', 'See their ribbon rack whenever they sign in.'],
      ['Company leaders', 'Know which of their cadets’ awards are still waiting.'],
      ['S1, Personnel', 'Keeps the registry and can award a ribbon to many cadets at once.'],
    ],
    facts: ['You set the list of ribbons your unit gives', 'Racks follow the order ribbons are worn', 'Sort by company or by award cycle'],
  },
  {
    slug: 'public-site', mockup: 'site', tone: 't-mist', label: 'Your unit’s website',
    title: 'A website your cadets can run',
    lead: 'Your unit gets its own address at yourschool.cadetcadre.com, with the pages already made. S5 changes the words and photos, no code needed.',
    steps: [
      ['Add your unit', 'Put in your name, crest and color. The site is ready to look at right away.'],
      ['Click and edit', 'Change a banner, photo or paragraph right on the page, and add pages when you need them.'],
      ['Publish when it’s right', 'Everything stays a draft until you preview it and publish.'],
    ],
    who: [
      ['Families and new students', 'Find leaders, events, photos and how to join.'],
      ['S5, Public Affairs', 'Keeps the site fresh from inside the portal.'],
      ['Instructors', 'Decide who is allowed to edit it.'],
    ],
    facts: ['Portal events and announcements show up by themselves', 'Looks right on phones and computers', 'You pick which pages are shown'],
  },
  {
    slug: 'roster', mockup: 'unit', tone: 't-blue', label: 'Roster and personnel',
    title: 'Your whole battalion on one roster',
    lead: 'Every cadet with their rank, position and LET level, sorted by company, platoon and squad. Each person sees the part their position needs.',
    steps: [
      ['Set up your companies', 'Name your companies and the positions you use.'],
      ['Place each cadet', 'Give a cadet a company, a rank and a position as you approve them.'],
      ['Access follows the position', 'A squad leader, an S4 and a battalion commander each get the tools for that job.'],
    ],
    who: [
      ['Cadets', 'See their own profile, duties and leaders.'],
      ['Company leaders', 'Work with the cadets in their company.'],
      ['S1 and instructors', 'Keep the battalion roster and everyone’s positions.'],
    ],
    facts: ['Rosters can be printed', 'Each school’s records are kept apart', 'People who can see others’ records use two-step sign-in'],
  },
  {
    slug: 'sign-up', mockup: 'approve', tone: 't-navy', label: 'Cadet sign-up',
    title: 'Cadets sign up, your unit approves',
    lead: 'Share one code with your cadets. They make their own accounts, and nobody gets in until someone from your unit says yes.',
    steps: [
      ['Share the code', 'Only people with your unit’s sign-up code can ask to join.'],
      ['Cadets make an account', 'They sign up from a phone or a computer. There is nothing to install.'],
      ['Approve the ones you know', 'New sign-ups wait in one list until your staff or instructors approve them.'],
    ],
    who: [
      ['Cadets', 'Sign up by themselves in a few minutes.'],
      ['S1, Personnel', 'Reviews new accounts and assigns positions.'],
      ['Instructors', 'Always have the final say.'],
    ],
    facts: ['No typing in accounts one at a time', 'A sign-up sees nothing until it is approved', 'Sign-up asks for a date of birth, and under-13s can’t join'],
  },
  {
    slug: 'promotion-boards', mockup: 'board', tone: 't-steel', label: 'Promotion boards',
    title: 'Run a promotion board without the paper',
    lead: 'Open a board, score each cadet as they answer, and see the totals add up while the board is still going.',
    steps: [
      ['S1 opens a board', 'Set the date and what cadets are scored on.'],
      ['Leaders score their cadets', 'Company leaders enter scores for their own company, then submit them.'],
      ['Close it and use the results', 'Scores lock when the board closes, and the results can be printed.'],
    ],
    who: [
      ['Cadets', 'See what to study for the position they want.'],
      ['Company leaders', 'Score their company and turn it in.'],
      ['S1, Personnel', 'Opens and closes boards and reviews every company.'],
    ],
    facts: ['Totals are worked out for you', 'Extra credit has its own column', 'Past boards stay on record'],
  },
  {
    slug: 'calendar', mockup: 'calendar', tone: 't-mist', label: 'Unit calendar',
    title: 'Everyone knows where to be',
    lead: 'Drill, PT, boards and inspections go on one calendar that cadets and parents can add to their own phones.',
    steps: [
      ['Add an event', 'Give it a time, a place and what to bring. It can last one day or several.'],
      ['Pick who can see it', 'Make it public, or keep it to leadership or one company’s leaders.'],
      ['People subscribe once', 'It works with Apple Calendar, Google Calendar and Outlook, and new events follow.'],
    ],
    who: [
      ['Cadets and families', 'See what’s next on the unit’s site or their own phone.'],
      ['Leaders', 'Plan on a private calendar with tasks and due dates.'],
      ['S3, Operations', 'Keeps the training schedule in one place.'],
    ],
    facts: ['Public events also show on your unit’s website', 'Leadership events stay private', 'Write an after-action review once it’s over'],
  },
  {
    slug: 'district-view', mockup: 'district', tone: 't-brass', label: 'District view',
    title: 'See every unit without asking for a report',
    lead: 'District staff get one portal for all their JROTC units: who is on track, who needs help and what is still missing.',
    steps: [
      ['Units connect', 'Each unit links to its district once, with a code.'],
      ['The district sets the list', 'For Army units, add the year’s checklist and say who checks off each item.'],
      ['Progress shows by unit', 'Finished, behind or missing: it is all on one screen.'],
    ],
    who: [
      ['District staff', 'Checklists, certifications, forms and policy letters across every unit.'],
      ['Instructors', 'Upload their certifications and follow their unit’s checklist.'],
      ['Schools', 'Can see when the district looked at their portal.'],
    ],
    facts: ['District staff can look at a unit’s records but not change them', 'Instructors get a reminder before a certification expires', 'Policy letters keep their past versions'],
  },
];

export const featurePath = (f) => `/features/${f.slug}`;
export const featureBySlug = (slug) => FEATURES.find(f => f.slug === slug);
