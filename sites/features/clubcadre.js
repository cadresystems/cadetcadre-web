// The cards in the clubcadre.com hero fan, in order, and the page each one
// opens (/features/<slug>, drawn by lib/feature.js). Same shape as
// ./cadresystems.js. No military words here (brand rule), and no prices.

export const FEATURES = [
  {
    slug: 'announcements', mockup: 'clubNews', tone: 't-mist', label: 'Announcements', product: 'club',
    title: 'Club news, without another group chat',
    lead: 'Post once and every member can find it. Important news stays pinned at the top instead of scrolling away under a hundred replies.',
    steps: [
      ['An officer writes it', 'Give it a title and say what members need to know.'],
      ['Pin what matters', 'Pinned posts stay at the top until you take them down.'],
      ['Members read it', 'The latest posts show on the club’s home page, with who wrote each one and when.'],
    ],
    who: [
      ['Members', 'One place to look for news from each of their clubs.'],
      ['Officers', 'Post, edit and pin, if their role allows it.'],
      ['Advisors', 'Choose which officers can post.'],
    ],
    facts: ['Only that club’s members see its posts', 'Edit a post any time to fix a mistake', 'Deleted one by accident? You can undo it right away'],
  },
  {
    slug: 'service-hours', mockup: 'clubHours', tone: 't-steel', label: 'Service hours', product: 'club',
    title: 'Service hours that are ready when seniors need them',
    lead: 'Members log hours as they earn them and an advisor approves them. No shoebox of signed slips to add up in May.',
    steps: [
      ['A member logs the hours', 'They enter what they did, when, and for how long.'],
      ['The club reviews them', 'An advisor or an officer with permission approves each entry. Nobody can approve their own.'],
      ['The total keeps itself', 'Approved hours add up for each member, next to the club’s yearly goal.'],
    ],
    who: [
      ['Members', 'Always know how many hours they have and what is still pending.'],
      ['Officers', 'See who is close to the goal and who needs a hand.'],
      ['Advisors', 'Approve hours as they come in instead of all at once.'],
    ],
    facts: ['Each club sets its own yearly goal', 'Hours stay on record if a member leaves the club', 'Totals can be downloaded as a spreadsheet'],
  },
  {
    slug: 'club-pages', mockup: 'clubPage', tone: 't-forest', label: 'A page for every club', product: 'club',
    title: 'Help students find their club',
    lead: 'New students can see which clubs their school has, read what each one is about and ask to join, without hunting for the right teacher.',
    steps: [
      ['The club says what it is about', 'Add a name and a short description.'],
      ['Decide how people join', 'Let anyone in, approve each request, or keep the club invite-only.'],
      ['Students ask to join', 'Officers and advisors see the request and say yes or no.'],
    ],
    who: [
      ['New students', 'Browse their school’s clubs and ask to join in one tap.'],
      ['Members', 'Open the club’s home page for events and news.'],
      ['Officers', 'See who is waiting to join.'],
    ],
    facts: ['Students see the clubs at their own school', 'Member lists are only for people in the club', 'A student can be in as many clubs as they like'],
  },
  {
    slug: 'club-home', mockup: 'club', tone: 't-green', label: 'Club home', product: 'club',
    title: 'Everything about your club on one page',
    lead: 'Open your club and see who is in it, what is coming up and the latest news. It is the first place to look, for members and officers alike.',
    steps: [
      ['Sign in once', 'Use one account for every club you belong to.'],
      ['Pick a club', 'My clubs lists all of yours, along with any requests still waiting.'],
      ['See what is new', 'The next events, latest announcements and member count are right there.'],
    ],
    who: [
      ['Members', 'Know when and where to be next.'],
      ['Officers', 'See new requests to join as they come in.'],
      ['Advisors', 'Check on the club without chasing anyone for an update.'],
    ],
    facts: ['Runs in the browser, on a phone or a computer', 'Each club’s records stay with that club', 'Sign in with a school Google or Microsoft account'],
  },
  {
    slug: 'check-in', mockup: 'checkin', tone: 't-navy', label: 'Event check-in', product: 'club',
    title: 'Attendance that takes itself',
    lead: 'No sign-in sheet to pass around. An officer shows a code, members enter it on their phones, and the list is done.',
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
  {
    slug: 'calendar', mockup: 'clubCalendar', tone: 't-mist', label: 'Club calendar', product: 'club',
    title: 'Every meeting and event, in one list',
    lead: 'Put meetings, service days, socials and fundraisers on the club’s calendar so members always know when and where to show up.',
    steps: [
      ['Add the event', 'Set the date, time, place and any details members need.'],
      ['Members see it', 'The next few events show on the club’s home page, and the rest on its calendar.'],
      ['Take attendance there', 'Open check-in from the event itself when people arrive.'],
    ],
    who: [
      ['Members', 'See what is coming up and what they have been to.'],
      ['Officers', 'Add, change or cancel events, if their role allows it.'],
      ['Advisors', 'Know what the club has planned.'],
    ],
    facts: ['Canceled events stay listed, crossed out, so nobody shows up by mistake', 'Each club has its own calendar', 'Attendance is optional for every event'],
  },
  {
    slug: 'activities-office', mockup: 'clubOffice', tone: 't-forest', label: 'Activities office view', product: 'club',
    title: 'Every club at your school, in one view',
    lead: 'The activities office can see which clubs are running, who advises them and how active they are, without a spreadsheet for each one.',
    steps: [
      ['Add your clubs', 'Create each club once and name its advisor.'],
      ['Let advisors take over', 'They approve members, pick officers and run their own club.'],
      ['Step in when you need to', 'Open any club to see its members and requests, or to change who runs it.'],
    ],
    who: [
      ['Activities directors', 'Create clubs, name advisors and see them all in one list.'],
      ['Advisors', 'Look after their own club without waiting on the office.'],
      ['School leaders', 'Can be added as school admins, so more than one person can help.'],
    ],
    facts: ['The school decides which clubs use ClubCadre', 'More than one person can manage the school’s clubs', 'Accounts that manage a club use two-step sign-in'],
  },
  {
    slug: 'officer-roles', mockup: 'clubRoles', tone: 't-steel', label: 'Officer roles', product: 'club',
    title: 'Give each officer the access their job needs',
    lead: 'A treasurer and a secretary don’t need the same tools. Set what each role can do once, and hand it over when new officers take over.',
    steps: [
      ['Start with ready-made roles', 'President, vice president, secretary, treasurer and more are already set up.'],
      ['Choose what each one can do', 'Post news, plan events, take attendance or approve members.'],
      ['Assign people', 'Give a member a role and they have the right tools straight away.'],
    ],
    who: [
      ['Members', 'Can see who the officers are.'],
      ['Officers', 'Get the tools for their job and nothing extra.'],
      ['Advisors', 'Stay in charge of who holds each role.'],
    ],
    facts: ['People can only give out roles below their own', 'Officers who can manage a club use two-step sign-in', 'A role in one club gives no access to another'],
  },
];
