// The cards in the cadresystems.org hero fan, in order, and the page each one
// opens (/features/<slug>, drawn by lib/feature.js). Say only what the products
// really do: check docs/ and the portal pages before changing a claim.
//   product  'cadet' (CadetCadre, live) or 'club' (ClubCadre, coming 2027)
//   steps    how it works, in order     who  what each person does or sees
//   facts    short points for the "Good to know" list

export const FEATURES = [
  {
    slug: 'uniforms', mockup: 'uniforms', tone: 't-steel', label: 'Uniform issue', product: 'cadet',
    title: 'Uniform requests that don’t get lost',
    lead: 'A missing belt or a coat that no longer fits becomes a request your supply staff can see, approve and close, instead of a note someone has to remember.',
    steps: [
      ['A request goes in', 'The company’s supply assistant picks the cadet from the roster, then the item and the size.'],
      ['Supply approves it', 'Battalion supply sees every open request in one list and approves what can be filled. The person who asked gets an email.'],
      ['The item is received', 'Once the cadet has it, the request is marked received, so nothing stays open by mistake.'],
    ],
    who: [
      ['Cadets', 'See their own requests and where each one stands.'],
      ['Company leaders', 'See every request for their company.'],
      ['S4, Logistics', 'Works the whole battalion’s list and keeps sizes on file.'],
    ],
    facts: ['Covers uniform parts, PT gear, rank, ribbons, medals and arcs', 'Uniform sizes are kept for each cadet', 'Supply requests have their own list'],
  },
  {
    slug: 'awards', mockup: 'awards', tone: 't-brass', label: 'Ribbons and awards', product: 'cadet',
    title: 'Every ribbon, from recommended to worn',
    lead: 'Keep your unit’s ribbons, who has earned them and who is still waiting for one in the same place, so no cadet’s award slips through.',
    steps: [
      ['Someone recommends a cadet', 'A signed-in member picks the cadet and the ribbon, and says why they earned it.'],
      ['Staff review it', 'Battalion staff read every recommendation before any award is made.'],
      ['The ribbon is issued', 'Supply marks it issued when it is handed over, and it shows on the cadet’s ribbon rack.'],
    ],
    who: [
      ['Cadets', 'See their own ribbon rack on their home page.'],
      ['Company leaders', 'See which awards in their company are still waiting.'],
      ['Battalion staff', 'Review recommendations and award a ribbon to many cadets at once.'],
    ],
    facts: ['Your unit sets its own list of ribbons', 'Ribbons are kept in the order they are worn', 'Awards can be sorted by company and award cycle'],
  },
  {
    slug: 'school-sites', mockup: 'site', tone: 't-mist', label: 'A site for every school', product: 'cadet',
    title: 'A public site your unit runs itself',
    lead: 'Every unit gets its own website at yourschool.cadetcadre.com. It starts ready-made, and your cadets can change it without writing any code.',
    steps: [
      ['Make it yours', 'Add your unit’s name, crest and color. The pages are already laid out.'],
      ['Edit right on the page', 'Click a banner, photo or paragraph and change it. Add pages for teams, documents or newsletters.'],
      ['Preview, then publish', 'Look at the site the way a visitor will, then make it live. Edits stay a draft until you publish.'],
    ],
    who: [
      ['Families and new students', 'Find events, leaders, photos and how to join.'],
      ['S5, Public Affairs', 'Keeps the pages and photos up to date.'],
      ['Instructors', 'Choose who is allowed to edit the site.'],
    ],
    facts: ['Events and announcements come straight from the portal', 'Works on a phone and a computer', 'You choose which pages the site shows'],
  },
  {
    slug: 'cadetcadre', mockup: 'unit', tone: 't-blue', label: 'CadetCadre for JROTC', product: 'cadet',
    title: 'The whole JROTC unit in one place',
    lead: 'CadetCadre brings the roster, calendar, awards, uniforms and announcements together, and gives every cadet, staff section and instructor the tools their position needs.',
    steps: [
      ['An instructor requests your school', 'It is a short form on cadetcadre.com. We confirm it comes from your program, then open your unit.'],
      ['Cadets sign up with your code', 'Only people with your unit’s sign-up code can ask to join.'],
      ['You approve each one', 'Nobody gets in until your unit says so. Then you give them a company and a position.'],
    ],
    who: [
      ['Cadets', 'Their duties, announcements, ribbons and study guides, from any phone.'],
      ['Cadet staff', 'Tools for their own section, from S1 personnel to S6 technology.'],
      ['Instructors', 'The whole unit at a glance, with the final say on who can do what.'],
    ],
    facts: ['Works beside the official systems your program reports in', 'Each school is kept apart from every other school', 'People who can see others’ records use two-step sign-in'],
  },
  {
    slug: 'clubcadre', mockup: 'club', tone: 't-green', label: 'ClubCadre for clubs', product: 'club',
    title: 'The same idea, for every other club',
    lead: 'ClubCadre gives honor societies, student government, robotics and every other group a home of their own for members, events, attendance and service hours.',
    steps: [
      ['The school adds its clubs', 'The activities office sets up each club and names its advisor.'],
      ['Students join', 'They use the club’s code or ask to join, and are in once the club approves them.'],
      ['Officers run it', 'Each officer gets the access their job needs, and the advisor can always see what is going on.'],
    ],
    who: [
      ['Members', 'What is coming up, the latest news and their own attendance.'],
      ['Officers', 'Post news, plan events and take attendance.'],
      ['Advisors', 'Approve members and hours, and choose what officers can do.'],
    ],
    facts: ['One account covers every club a student belongs to', 'Clubs can’t see each other’s members or records', 'Schools on the early-access list hear first'],
  },
  {
    slug: 'calendar', mockup: 'calendar', tone: 't-steel', label: 'Unit calendar', product: 'cadet',
    title: 'One calendar everyone can trust',
    lead: 'Practices, drill meets, boards and inspections go on one calendar, so cadets and families stop asking which group chat had the right time.',
    steps: [
      ['Staff add the event', 'Set the date, time, place and what to bring. Events can run for more than one day.'],
      ['Choose who sees it', 'Put it on the public calendar, or keep it to leadership or to one company’s leaders.'],
      ['It reaches people’s phones', 'Anyone can subscribe in Apple Calendar, Google Calendar or Outlook, and new events show up there too.'],
    ],
    who: [
      ['Cadets and families', 'See what is next on the unit’s site or their own calendar app.'],
      ['Leaders', 'Get a private calendar for planning, with tasks and due dates.'],
      ['S3, Operations', 'Keeps the unit’s schedule in one place.'],
    ],
    facts: ['Events also show on your unit’s public site', 'Leadership events stay off the public calendar', 'Nothing extra to install'],
  },
  {
    slug: 'district-view', mockup: 'district', tone: 't-navy', label: 'District view', product: 'cadet',
    title: 'Every unit in the district, on one screen',
    lead: 'District staff can see how each JROTC unit is doing without asking every school to send another report.',
    steps: [
      ['Units connect to the district', 'Each school’s unit links to its district once, with a code.'],
      ['The district sets the checklist', 'For Army units, add the year’s items and say whether the unit or the district checks each one off.'],
      ['Progress shows up as it happens', 'See which units are done, which are behind and what is still missing.'],
    ],
    who: [
      ['District staff', 'Checklists, certifications and forms for every unit, in one portal.'],
      ['Instructors', 'Upload their own certifications and see their unit’s checklist.'],
      ['Schools', 'Can see a record of when the district visited their unit’s portal.'],
    ],
    facts: ['District staff can view a school’s JROTC records but not change them', 'Instructors get email reminders before a certification expires', 'Policy letters are shared with the right people and past versions are kept'],
  },
  {
    slug: 'check-in', mockup: 'checkin', tone: 't-mist', label: 'Event check-in', product: 'club',
    title: 'Attendance that takes itself',
    lead: 'With ClubCadre, there is no sign-in sheet to pass around. An officer shows a code, members enter it on their phones, and the list is done.',
    steps: [
      ['An officer opens check-in', 'One tap at the start of the meeting shows a short code.'],
      ['Members enter the code', 'Each one signs in on their own phone and types it in.'],
      ['The list fills in', 'Officers see who is here, and can mark anyone late, excused or absent by hand.'],
    ],
    who: [
      ['Members', 'Check in within seconds and see their own attendance.'],
      ['Officers', 'Skip the paper sheet and the typing afterward.'],
      ['Advisors', 'See how often each member comes over the school year.'],
    ],
    facts: ['The code stops working by itself after a few minutes', 'Members who check in late are marked late', 'Totals can be downloaded as a spreadsheet'],
  },
];
