// security.txt (RFC 9116, https://securitytxt.org/): tells security
// researchers how to report a vulnerability. Served at
// /.well-known/security.txt on every host the Worker answers for
// (cadetcadre.com, school subdomains, clubcadre.com, cadresystems.org), with
// /security.txt redirecting there. The policy itself is the page at
// https://cadetcadre.com/security (src/platform/legal/security.js).
//
// Renew before EXPIRES: RFC 9116 says to keep it under a year away. Bump the
// date, and the policy page's "updated" date if the policy changed.

export const SECURITY_CONTACT = 'mailto:security@cadetcadre.com';
export const SECURITY_POLICY = 'https://cadetcadre.com/security';
export const SECURITY_EXPIRES = '2027-12-31T23:59:59.000Z';

// Hosts that get their own Canonical line. Anything else (the workers.dev
// test address, local dev) still gets the file, without a Canonical.
const OWN_ZONES = ['cadetcadre.com', 'clubcadre.com', 'cadresystems.org'];

export function isOwnHost(host) {
  const h = String(host || '').toLowerCase();
  return OWN_ZONES.some((z) => h === z || h.endsWith(`.${z}`));
}

export function securityTxt(host) {
  const lines = [
    '# Cadre Systems (CadetCadre and ClubCadre)',
    '# Found a security problem? Please tell us privately. See the policy.',
    `Contact: ${SECURITY_CONTACT}`,
    `Expires: ${SECURITY_EXPIRES}`,
    `Policy: ${SECURITY_POLICY}`,
    'Preferred-Languages: en',
  ];
  if (isOwnHost(host)) lines.push(`Canonical: https://${String(host).toLowerCase()}/.well-known/security.txt`);
  return `${lines.join('\n')}\n`;
}

// Returns a Response for /.well-known/security.txt and /security.txt, or null
// for any other path.
export function serveSecurityTxt(request) {
  const url = new URL(request.url);
  if (url.pathname === '/security.txt') {
    return new Response(null, {
      status: 301,
      headers: { Location: `${url.origin}/.well-known/security.txt` },
    });
  }
  if (url.pathname !== '/.well-known/security.txt') return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const body = securityTxt(url.hostname);
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
