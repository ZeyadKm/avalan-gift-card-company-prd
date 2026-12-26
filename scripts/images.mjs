/** Draws the app icons and the picture shown when the link is shared. Run after `npm run build:demo`, only when the look changes. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const petal = (r0, a, k, n) => Array.from({ length: n }, (_, i) => { const f = (i / n) * Math.PI * 2; return `${Array.from({ length: 241 }, (_, s) => { const t = (s / 240) * Math.PI * 2, r = r0 + a * Math.cos(k * t + f); return `${s ? 'L' : 'M'}${(256 + r * Math.cos(t)).toFixed(1)} ${(256 + r * Math.sin(t)).toFixed(1)}`; }).join('')}Z`; }).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ffce00"/><g fill="none" stroke="#2d2c2b" stroke-width="11"><path d="${petal(148, 44, 8, 3)}"/></g><circle cx="256" cy="256" r="58" fill="#c04400"/></svg>\n`;
writeFileSync('public/icon.svg', svg);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const n of [180, 192, 512]) { await page.setViewportSize({ width: n, height: n }); await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw}</style>${svg}`); await page.screenshot({ path: `public/icon-${n}.png` }); }
const home = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await home.goto(new URL('../dist-demo/index.html', import.meta.url).href); await home.locator('#to').fill('نورة');
await home.addStyleTag({ content: '.sandbox-bar,.top nav,.top .lang,.hero-foot,.hero-hint,.note-foot,.home>section:not(.hero),.foot,.skip{display:none!important}.hero{height:630px;padding:96px 90px 0!important}.hero h1{font-size:62px!important;margin-bottom:26px!important}.top{padding:26px 90px!important}.top .brand{font-size:38px}' });
await home.evaluate(() => { document.activeElement.blur(); return document.fonts.ready; }); await home.waitForTimeout(300);
await home.screenshot({ path: fileURLToPath(new URL('../public/share.jpg', import.meta.url)), type: 'jpeg', quality: 82 });
await browser.close();
