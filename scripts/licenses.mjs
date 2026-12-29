// Third-party licenses. Two jobs:
//
//   node scripts/licenses.mjs            (part of `npm run build`)
//     Writes dist/licenses.txt with the license text of every package the
//     site is built from. MIT, BSD, Apache and the font license all let us use
//     the work for free on the condition that this text goes along with it.
//   node scripts/licenses.mjs --check    (CI)
//     Only checks.
//
// Both fail when a package we ship has a license that isn't on the list
// below, so nothing that could force us to open source the app (GPL, AGPL,
// SSPL...) gets in unnoticed. Before adding a license here, read it.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ALLOWED = new Set([
  'MIT', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'Zlib', 'BlueOak-1.0.0', 'Unlicense', 'CC0-1.0',
  'OFL-1.1', // fonts: free to use and bundle, just not to sell on their own
]);
// Build tools npm lists under a package we ship. They run on our machines and
// never reach the site, so their terms don't touch our code.
export const BUILD_ONLY = {
  lightningcss: 'MPL-2.0', // compresses the CSS during the build
  sentry: 'FSL-1.1-Apache-2.0', // Sentry's upload tool; may be used by anyone who isn't selling a Sentry competitor
};

// "(MPL-2.0 OR Apache-2.0)" is fine if one choice is; "A AND B" needs both.
export function allowed(expr) {
  const s = String(expr || '').trim().replace(/^\((.*)\)$/, '$1');
  if (!s) return false;
  if (/\sOR\s/i.test(s)) return s.split(/\sOR\s/i).some(allowed);
  if (/\sAND\s/i.test(s)) return s.split(/\sAND\s/i).every(allowed);
  return ALLOWED.has(s);
}

export function shippedPackages(lock) {
  return Object.entries(lock.packages)
    .filter(([path, p]) => path && !p.dev && !p.optional && !p.devOptional && !p.link)
    .map(([path, p]) => ({ path, name: path.split('node_modules/').pop(), version: p.version, license: p.license }));
}

function main() {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const pkgs = shippedPackages(lock);
  const bad = [];
  const texts = new Map();
  for (const p of pkgs) {
    if (!p.license && existsSync(join(p.path, 'package.json'))) p.license = JSON.parse(readFileSync(join(p.path, 'package.json'), 'utf8')).license;
    if (BUILD_ONLY[p.name] && BUILD_ONLY[p.name] === p.license) continue;
    if (!allowed(p.license)) { bad.push(`${p.name}@${p.version}: ${p.license || 'no license'}`); continue; }
    const file = existsSync(p.path) && readdirSync(p.path).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
    const text = file ? readFileSync(join(p.path, file), 'utf8').trim() : '(The package has no license file. Its license is named above.)';
    if (!texts.has(text)) texts.set(text, []);
    texts.get(text).push(`${p.name} ${p.version} (${p.license})`);
  }
  if (bad.length) {
    console.error(`Packages with a license we haven't cleared (see scripts/licenses.mjs):\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  if (!process.argv.includes('--check')) {
    const rule = '\n\n' + '-'.repeat(72) + '\n\n';
    writeFileSync('dist/licenses.txt', 'CadetCadre is built with these open source packages and fonts. Thank you to\nthe people who make them.'
      + rule + [...texts].map(([text, names]) => `${names.join('\n')}\n\n${text}`).join(rule) + '\n');
  }
  console.log(`licenses: ${pkgs.length} shipped packages, all cleared.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
