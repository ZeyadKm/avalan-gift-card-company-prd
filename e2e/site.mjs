/** Checks what surrounds the app: speed headers, link previews and closing on the server; memory between visits on the static site.
 *  Usage: npm run build && npm run build:pages && npm run e2e:site */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

async function server() {
  const dir = mkdtempSync(join(tmpdir(), 'avalan-site-')), base = 'http://localhost:8793';
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/node.ts'], { env: { ...process.env, PORT: '8793', AVALAN_DATA: dir, AVALAN_URL: 'https://gifts.example', AVALAN_PROXY_HOPS: '1' }, stdio: ['ignore', 'pipe', 'ignore'] });
  const gone = new Promise((ok) => p.on('exit', ok));
  try {
    await new Promise((ok, no) => { p.stdout.on('data', (d) => { if (String(d).includes('Avalan sandbox')) ok(); }); p.on('exit', () => no(new Error('server did not start'))); });
    const get = (path, headers = {}) => fetch(base + path, { headers });
    assert.equal(await (await get('/healthz')).text(), 'ok');
    const home = await get('/'), html = await home.text(), js = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
    assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert.match(html, /content="https:\/\/gifts\.example\/share\.jpg"/); assert.doesNotMatch(html, /__SITE__/);
    for (const [ask, enc] of [['br, gzip', 'br'], ['gzip', 'gzip']]) { const r = await get(js, { 'accept-encoding': ask }); assert.equal(r.headers.get('content-encoding'), enc); assert.match(r.headers.get('cache-control'), /immutable/); assert.match(r.headers.get('content-type'), /javascript/); await r.arrayBuffer(); }
    assert.equal((await get('/assets/gone.js')).status, 404);
    // A gift link shown in a chat says it is a gift, and nothing else.
    const gift = await (await get('/g/anything')).text(); assert.match(gift, /og:title" content="وصلتك هدية"/);
    assert.equal((await get('/share.jpg')).headers.get('content-type'), 'image/jpeg');
    // Behind one proxy, a forged address further left does not buy more tries.
    const tryLogin = (ip) => fetch(`${base}/api/staff/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `${ip}, 203.0.113.9` }, body: JSON.stringify({ email: `${ip}@x.example`, password: 'no' }) });
    let last = 0; for (let i = 0; i < 61; i++) last = (await tryLogin(`10.0.0.${i}`)).status; assert.equal(last, 429);
  } finally { p.kill('SIGTERM'); await gone; rmSync(dir, { recursive: true, force: true }); }
  assert.equal(p.exitCode, 0, 'closes cleanly'); console.log('server: compressed, cached, previewed, closes cleanly');
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** Served from a folder, as GitHub Pages does, and under the content rules Netlify sends. */
const CSP = readFileSync('netlify.toml', 'utf8').match(/Content-Security-Policy = "([^"]+)"/)[1];
const statics = createServer((q, s) => {
  const path = new URL(q.url, 'http://x').pathname, f = path.startsWith('/avalan/') && join('dist-pages', normalize(path.slice(8) || 'index.html'));
  if (!f || !existsSync(f)) { s.writeHead(404).end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'text/plain', 'content-security-policy': CSP }).end(readFileSync(f));
});
async function site() {
  const browser = await chromium.launch(), url = 'http://localhost:8794/avalan/', errors = [];
  try {
    const ctx = await browser.newContext(), page = await ctx.newPage(); page.setDefaultTimeout(15000);
    ctx.on('weberror', (e) => errors.push(e.error().message)); ctx.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    await ctx.addInitScript(() => { try { localStorage.setItem('avalan:lang', 'en'); } catch {} });
    await page.goto(url); await page.locator('#to').fill('Noura'); await page.getByRole('button', { name: /Continue the gift/ }).click();
    await page.getByLabel('Their mobile').fill('0509994321'); await page.getByLabel(/Your name, as/).fill('Hind'); await page.getByLabel('Your mobile', { exact: true }).fill('0551237788');
    await page.getByRole('button', { name: /Pay and send/ }).click(); await page.getByText(/Delivered on WhatsApp/).waitFor();
    await page.reload(); await page.getByText(/Delivered on WhatsApp/).waitFor(); // a reload keeps the gift
    const other = await ctx.newPage(); await other.goto(`${url}#/sandbox`); await other.locator('.messages li', { hasText: '4321' }).getByRole('link', { name: 'Open the link' }).click();
    await other.locator('#last4').fill('4321'); await other.getByRole('button', { name: 'Open the gift' }).click(); await other.getByRole('checkbox', { name: /Rakwa/ }).waitFor();
    await page.reload(); await page.getByText(/has not chosen|have not chosen|Opened/).first().waitFor(); // and sees what the second tab did
    await page.goto(`${url}#/partners`); await page.getByRole('button', { name: /operations/ }).click(); await page.locator('.verdict[data-ok]').waitFor();
    await page.goto(`${url}#/sandbox`); await page.getByRole('button', { name: 'Start over' }).click(); await page.waitForEvent('load'); await page.locator('.clock').waitFor();
    await page.waitForTimeout(300); assert.equal(await page.locator('.messages li', { hasText: '4321' }).count(), 0);
    // A copy that cannot be read is replaced, not shown as an error.
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('avalan:sandbox') ?? '{}'); localStorage.setItem('avalan:sandbox', JSON.stringify({ ...s, db: 'AAAA' })); });
    await page.goto(url); await page.reload(); await page.getByText('Rakwa').first().waitFor();
    assert.deepEqual(errors, []); console.log('static site: keeps its memory, across reloads and tabs');
  } finally { await browser.close(); }
}
await new Promise((ok) => statics.listen(8794, ok));
if (process.argv[2] === 'serve') console.log('http://localhost:8794/avalan/index.html');
else { const r = await Promise.allSettled([server(), site()]); statics.close(); for (const x of r) if (x.status === 'rejected') { console.error(x.reason); process.exitCode = 1; } }
