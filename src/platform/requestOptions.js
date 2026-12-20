// Choices for the "Request your school" form (pages/RequestSchool.jsx).

// USPS codes. The request saves the code, so admins see "Tampa, FL".
export const US_STATES = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([value, label]) => ({ value, label }));

// JROTC also runs in the territories and at DoDEA schools overseas.
export const US_TERRITORIES = [
  ['AS', 'American Samoa'], ['GU', 'Guam'], ['MP', 'Northern Mariana Islands'],
  ['PR', 'Puerto Rico'], ['VI', 'U.S. Virgin Islands'],
].map(([value, label]) => ({ value, label }));

export const OVERSEAS = [
  ['AE', 'Armed Forces Europe (DoDEA)'], ['AP', 'Armed Forces Pacific (DoDEA)'], ['AA', 'Armed Forces Americas (DoDEA)'],
].map(([value, label]) => ({ value, label }));

const ALL_PLACES = [...US_STATES, ...US_TERRITORIES, ...OVERSEAS];

// Turns an answer saved before the dropdown ("Florida", "fl", "FL") into its
// code, or '' when it matches nothing so the visitor picks again.
export function toStateCode(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  const hit = ALL_PLACES.find((p) => p.value.toLowerCase() === s || p.label.toLowerCase() === s);
  return hit ? hit.value : '';
}

export const OTHER_ROLE = '__other';

const SENIOR = {
  army: ['Senior Army Instructor (SAI)', 'Army Instructor (AI)', 'Director of Army Instruction (DAI)'],
  air_force: ['Senior Aerospace Science Instructor (SASI)', 'Aerospace Science Instructor (ASI)'],
  navy: ['Senior Naval Science Instructor (SNSI)', 'Naval Science Instructor (NSI)'],
  marine_corps: ['Senior Marine Instructor (SMI)', 'Marine Instructor (MI)'],
};

// The roles offered for a program: its instructors first, then roles every
// program shares. "Other" (a text box) is added by the form.
export function roleOptions(branch) {
  return [
    ...(SENIOR[branch] || SENIOR.army),
    'School administrator (principal or assistant principal)',
    'District staff',
    'Cadet',
  ];
}

// Which dropdown entry a saved title belongs to: one of the options, or
// "Other" when it was typed in (or saved under another program's list).
export function roleChoiceFor(title, branch) {
  const t = String(title || '').trim();
  if (!t) return '';
  return roleOptions(branch).includes(t) ? t : OTHER_ROLE;
}

// "Your role" on the Contact page (pages/Contact.jsx). Anyone can write in, so
// it lists Army instructors plus the people around a unit; "Other" (a text
// box, added by the form) covers everyone else, like other services' instructors.
export const CONTACT_ROLES = [
  'Senior Army Instructor (SAI)',
  'Army Instructor (AI)',
  'Director of Army Instruction (DAI)',
  'School administrator',
  'District staff',
  'Cadet',
  'Parent',
];
