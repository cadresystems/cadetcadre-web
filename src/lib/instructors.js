// Who counts as an instructor for the home dashboard. Only SAI and AI (and a
// DAI, who isn't a cadet either) get the instructor view; Battalion
// Commander, XO and every other cadet officer keep the cadet dashboard.
export const INSTRUCTOR_ROLES = ['senior_army_instructor', 'army_instructor', 'district_army_instructor'];
export const isInstructorRole = (role) => INSTRUCTOR_ROLES.includes(role);
