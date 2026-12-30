// Shared look for the Cadre Systems company site (cadresystems.org) and the
// ClubCadre product site (clubcadre.com). Colours and type come from the
// Cadre Systems brand kit: Command Navy, Command Blue, Steel, Brass (CadetCadre
// only), Club Green (ClubCadre only), Field White; Rajdhani headings, Inter body.

export const COLORS = {
  navy: '#0D1B2A',
  navy2: '#13263A',
  blue: '#1B6CA8',
  steel: '#4A90D9',
  brass: '#C9A84C',
  green: '#3FB68B',
  greenInk: '#1E7A57',
  white: '#F4F6F9',
  muted: '#8296AD',
};

// The two-chevron mark. `lower` is the second chevron's colour: steel for
// Cadre Systems, brass for CadetCadre, green for ClubCadre.
export function mark(lower, size = 44, upper = COLORS.blue) {
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true"><polyline points="10,36 32,14 54,36" stroke="${upper}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="10,50 32,28 54,50" stroke="${lower}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function favicon(lower) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" rx="200" fill="${COLORS.navy}"/><g transform="translate(192 176) scale(10)" fill="none"><polyline points="10,36 32,14 54,36" stroke="${COLORS.blue}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="10,50 32,28 54,50" stroke="${lower}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The brand fonts, served by this Worker (sites/public/fonts), so visiting a
// page sends nothing to Google. Same files as the app's Fontsource packages.
const face = (family, weight, file) => `@font-face{font-family:${family};font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/${file}) format("woff2")}`;
const FONTS = [
  face('Inter', '100 900', 'inter-latin-wght-normal.woff2'),
  ...[500, 600, 700].map((w) => face('Rajdhani', w, `rajdhani-latin-${w}-normal.woff2`)),
].join('\n');

// Styles every page shares. `accent` is the product colour (steel or green).
export function baseCss(accent, accentInk) {
  const c = COLORS;
  return `
${FONTS}
:root{--navy:${c.navy};--navy2:${c.navy2};--blue:${c.blue};--steel:${c.steel};--brass:${c.brass};--green:${c.green};--white:${c.white};--muted:${c.muted};--accent:${accent};--accent-ink:${accentInk};--line:rgba(255,255,255,.09);--ink:#0D1B2A;--ink-muted:#4F5F73;--radius:14px}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{animation:none!important;transition:none!important}}
body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.6;color:var(--white);background:var(--navy);-webkit-font-smoothing:antialiased}
a{color:inherit}
img,svg{display:block}
h1,h2,h3,.display{font-family:Rajdhani,Inter,system-ui,sans-serif;font-weight:700;line-height:1.05;letter-spacing:.01em;margin:0}
p{margin:0}
.wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 24px}
.eyebrow{font-family:Rajdhani,Inter,sans-serif;font-weight:600;font-size:13px;letter-spacing:.2em;text-transform:uppercase;color:var(--accent)}
.lockup{display:inline-flex;align-items:center;gap:14px;text-decoration:none}
.lockup .mark{flex:none}
.wordmark{display:flex;flex-direction:column;gap:3px}
.wordmark__name{font-family:Rajdhani,Inter,sans-serif;font-weight:700;font-size:24px;line-height:1;letter-spacing:.1em;text-transform:uppercase;color:#fff}
.wordmark__name b{font-weight:700;color:var(--accent)}
.wordmark__sub{font-family:Rajdhani,Inter,sans-serif;font-weight:600;font-size:10.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--muted)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font-family:Rajdhani,Inter,sans-serif;font-weight:700;font-size:15px;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;border-radius:10px;padding:13px 22px;border:1px solid transparent;cursor:pointer;line-height:20px;transition:background .15s,border-color .15s,color .15s,transform .15s,scale .12s}
.btn:hover{transform:translateY(-1px)}
.btn:active{scale:.97}
.btn--primary{background:var(--blue);color:#fff}
.btn--primary:hover{background:var(--steel);color:var(--navy)}
.btn--ghost{background:transparent;color:#fff;border-color:rgba(255,255,255,.28)}
.btn--ghost:hover{border-color:var(--accent)}
.btn .arrow{transition:transform .15s}
.btn:hover .arrow{transform:translateX(3px)}
:focus-visible{outline:2px solid var(--steel);outline-offset:3px;border-radius:6px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;
}

// The page shell. Everything but the fonts is inline.
export function page({ title, description, canonical, themeColor = COLORS.navy, css, body, nonce, scripts = '', noindex = false, siteName = '', jsonLd = null }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:type" content="website">
${siteName ? `<meta property="og:site_name" content="${esc(siteName)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta name="theme-color" content="${themeColor}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
${jsonLd ? `<script type="application/ld+json" nonce="${nonce}">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
<style nonce="${nonce}">${css}</style>
</head>
<body>
${body}
${scripts}
</body>
</html>`;
}
