// Renders public/og.jpg (1200x630), the picture a shared cadetcadre.com link
// shows in Slack, iMessage and so on. Run after changing the brand or tagline:
//   node scripts/og-image.mjs   (needs Playwright with Chromium)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch {
  playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`);
}

const font = (path) => `data:font/woff2;base64,${readFileSync(new URL(`../node_modules/${path}`, import.meta.url)).toString('base64')}`;

const html = `<!doctype html><style>
@font-face{font-family:Rajdhani;font-weight:700;src:url(${font('@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2')})}
@font-face{font-family:Inter;font-weight:100 900;src:url(${font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;padding:76px 84px;display:flex;flex-direction:column;justify-content:space-between;color:#fff;
  background:radial-gradient(900px 620px at 100% 0,#1B6CA866,transparent 70%),radial-gradient(760px 520px at 0 100%,#C9A84C2E,transparent 70%),#0D1B2A}
.lockup{display:flex;align-items:center;gap:24px;font:700 54px/1 Rajdhani;letter-spacing:.1em}
.lockup b,h1 b{color:#C9A84C}
h1{font:700 98px/1 Rajdhani;white-space:nowrap;letter-spacing:.01em}
p{font:400 34px/1.4 Inter;color:#B4C0CF;margin-top:26px}
.url{font:600 28px/1 Inter;color:#6AA5E3}
</style>
<div class="lockup"><svg width="84" height="84" viewBox="0 0 64 64" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><polyline points="10,36 32,14 54,36" stroke="#1B6CA8"/><polyline points="10,50 32,28 54,50" stroke="#C9A84C"/></svg><span>CADET<b>CADRE</b></span></div>
<div><h1><b>Command</b> your program.</h1><p>The command portal for JROTC programs.</p></div>
<div class="url">cadetcadre.com</div>`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: new URL('../public/og.jpg', import.meta.url).pathname });
await browser.close();
console.log('wrote public/og.jpg');
