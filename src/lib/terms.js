// Which version of the Cadre Systems Terms of Service + Privacy Policy an
// account has agreed to. The text itself lives in src/platform/legal and is
// served at /terms and /privacy; components/TermsAcceptance.jsx asks for it.

// Change this whenever the Terms or Privacy Policy change materially: anyone
// whose recorded tosVersion differs is asked to agree again.
// 1.0 was the old single-school portal terms; 2.0 is the Cadre Systems terms.
export const CURRENT_TOS_VERSION = '2.0';

// True when this account still has to agree to the current terms.
export const needsTermsAcceptance = (userData) =>
  userData?.tosAccepted !== true || userData?.tosVersion !== CURRENT_TOS_VERSION;

// What the profile records when someone agrees.
export const termsAcceptedFields = () => ({
  tosAccepted:   true,
  tosAcceptedAt: new Date().toISOString(),
  tosVersion:    CURRENT_TOS_VERSION,
});
