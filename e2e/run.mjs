/** Drives the whole loop in a real browser: phone in Arabic, desktop in English. Each language gets its own fresh server.
 *  Usage: npm run build && npm run e2e, or: npm run e2e file:///…/index.html for the single-file demo. */
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const { chromium } = createRequire(import.meta.url)('playwright');
const given = process.argv[2], hash = !!given && /^file:|\.html$/.test(given);
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const T = { ar: { cont: /كمّل الهدية/, name: 'الاسم', phone: 'جوال المستلم', me: /اسمك كما/, mine: 'جوالك', pay: /ادفع وأرسل/, fix: 'صحّح الرقم', right: 'الرقم الصحيح', upd: 'حدّث وأرسل', delivered: /وصلت على واتساب/, failed: /لم نتمكن/, open: 'افتح الهدية', shopA: /ركوة/, shopB: /الورّاق/, confirm: /أكّد/, codes: 'رموزك جاهزة', thanks: /قل شكراً/, sendThanks: 'أرسل الشكر', claimed: /استلموها/, link: 'افتح الرابط' },
  en: { cont: /Continue the gift/, name: 'Name', phone: 'Their mobile', me: /Your name, as/, mine: 'Your mobile', pay: /Pay and send/, fix: 'Fix the number', right: 'The right number', upd: 'Update and send', delivered: /Delivered on WhatsApp/, failed: /could not reach/, open: 'Open the gift', shopA: /Rakwa/, shopB: /Alwarraq/, confirm: /Confirm/, codes: 'Your codes are ready', thanks: /Say thank you/, sendThanks: 'Send thanks', claimed: /Claimed\. /, link: 'Open the link' } };

async function server(port) {
  const dir = mkdtempSync(join(tmpdir(), 'avalan-e2e-'));
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/node.ts'], { env: { ...process.env, PORT: String(port), AVALAN_DATA: dir }, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((ok, no) => { p.stdout.on('data', (d) => { if (String(d).includes('Avalan sandbox')) ok(); }); p.on('exit', () => no(new Error('server did not start'))); });
  return { base: `http://localhost:${port}`, stop: () => { p.removeAllListeners('exit'); p.on('exit', () => rmSync(dir, { recursive: true, force: true })); p.kill(); } };
}
async function loop(lang, viewport, base) {
  const t = T[lang], ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' }), page = await ctx.newPage(), errors = [], a11y = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/40[0-9]|422|429/.test(m.text())) errors.push(m.text()); });
  await ctx.addInitScript((l) => { try { localStorage.setItem('avalan:lang', l); } catch {} }, lang);
  const go = async (p) => { if (hash) await page.evaluate((x) => { location.hash = x; }, p); else await page.goto(base + p); };
  const at = () => (hash ? new URL(page.url()).hash.slice(1) : new URL(page.url()).pathname);
  const snap = async (n) => {
    await page.locator('h1').first().waitFor(); // some pages arrive in their own file
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${lang} ${n} scrolls sideways by ${wide}px`);
    // Accessibility: every screen is scanned against WCAG 2.1 A/AA and axe best practice.
    await page.evaluate(AXE);
    for (const v of await page.evaluate(async () => (await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.impact}) ×${x.nodes.length}: ${x.nodes[0].html.slice(0, 160)} ${x.nodes[0].any[0]?.message ?? ''}`))) a11y.push(`${lang} ${n}: ${v}`);
    if (shots) await page.screenshot({ path: `${shots}/${lang}-${n}.png`, fullPage: true });
  };
  const btn = (n) => page.getByRole('button', { name: n });

  // Every public page opens on its own, without coming from another page.
  if (!hash) for (const p of ['/send', '/qattah', '/q/demo-qattah', '/mine', '/partners', '/sandbox', '/business', '/till', '/ops', '/nowhere', '/g/nope', '/t/nope']) { await page.goto(base + p); await page.locator('h1').waitFor(); await snap(`00${p.replaceAll('/', '-')}`); }
  // US-01: what is typed on the home page carries on.
  await page.goto(base); await page.locator('#to').fill(lang === 'ar' ? 'عبدالرحمن' : 'Abdulrahman');
  await page.locator('.denoms label', { hasText: '300' }).click(); await snap('01-home');
  await btn(t.cont).click();
  assert.equal(await page.getByLabel(t.name, { exact: true }).inputValue(), lang === 'ar' ? 'عبدالرحمن' : 'Abdulrahman');
  await btn(t.pay).click(); await snap('02-send-errors');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-invalid') === 'true');  // focus moves on the next frame
  // US-07: a failing number, then the sender fixes it.
  await page.getByLabel(t.phone).fill('0509990000'); await page.getByLabel(t.me).fill(lang === 'ar' ? 'هند' : 'Hind'); await page.getByLabel(t.mine, { exact: true }).fill('0551237788');
  await snap('03-send'); await btn(t.pay).click();
  await page.getByText(t.failed).waitFor(); await snap('04-failed');
  const track = at();
  await btn(t.fix).click(); await page.getByLabel(t.right).fill('0509994321'); await btn(t.upd).click();
  await page.getByText(t.delivered).waitFor(); await snap('05-delivered');
  // US-11 to US-14: act as the recipient.
  await go('/sandbox'); await page.getByRole('link', { name: t.link }).first().waitFor(); await snap('06-messages');
  await page.locator('.messages li', { hasText: '4321' }).getByRole('link', { name: t.link }).first().click();
  await page.locator('#last4').waitFor(); await snap('07-sealed');
  await page.locator('#last4').fill('1111'); await btn(t.open).click(); await page.locator('.problem').waitFor();
  await page.locator('#last4').fill('4321'); await btn(t.open).click();
  await page.getByRole('checkbox', { name: t.shopA }).check(); await page.getByRole('checkbox', { name: t.shopB }).check();
  await page.locator('.split input').first().fill('120'); assert.equal(await page.locator('.split input').nth(1).inputValue(), '180'); await snap('08-choose');
  await btn(t.confirm).click(); await page.getByRole('heading', { name: t.codes }).waitFor();
  const code = (await page.locator('.cards li', { hasText: t.shopA }).locator('.code').innerText()).replace(/\D/g, '');
  await page.getByLabel(t.thanks).fill(lang === 'ar' ? 'الله يسعدك يا هند' : 'Thank you, Hind'); await btn(t.sendThanks).click(); await page.locator('.thanks').waitFor({ state: 'detached' }); await snap('09-codes');
  await go(track); await page.getByText(t.claimed).waitFor(); assert.match(await page.locator('blockquote').innerText(), /هند|Hind/); await snap('10-claimed');
  // US-22: the till.
  await go('/partners'); await snap('11-partners'); await btn(/Rakwa|ركوة/).click();
  await page.locator('#code').fill(code); await page.locator('#code').press('Enter'); await page.locator('#amt').fill('45.50'); await page.locator('#amt').press('Enter');
  await page.getByText(/74\.5/).first().waitFor(); await snap('12-till');
  // US-18 to US-20: company list, refused maker, approval, receipt.
  await go('/partners'); await btn(/Khalid|خالد/).click(); await btn(/New list|قائمة جديدة/).click();
  await btn(/Try a list|جرّب بقائمة/).click(); await page.getByText(/Row 3|الصف 3/).waitFor(); await snap('13-list-errors');
  await page.locator('.rows a').first().click(); await page.locator('.panel').waitFor(); assert.equal(await btn(/Approve and send|اعتمد وأرسل/).count(), 0);
  await go('/partners'); await btn(/Maha|مها/).click(); await page.locator('.rows a').last().click();
  await btn(/Approve and send|اعتمد وأرسل/).click();
  await page.locator('.receipt').waitFor(); await snap('14-receipt');
  // A staff gift that cannot be delivered is corrected by the approver.
  await go('/partners'); await btn(/Khalid|خالد/).click(); await btn(/New list|قائمة جديدة/).click();
  await page.locator('.panel input[type=text], .panel input:not([type])').first().fill(lang === 'ar' ? 'فريق الدعم' : 'Support team');
  await page.locator('.panel textarea').first().fill('علي,0501110000,100'); await btn(/Send for approval|أرسل للاعتماد/).click(); await page.locator('.panel').waitFor({ state: 'detached' });
  await go('/partners'); await btn(/Maha|مها/).click(); await page.locator('.rows a').first().click(); await btn(/Approve and send|اعتمد وأرسل/).click();
  await page.locator('.alert').waitFor(); await btn(/^(Fix|أصلح)/).click(); await snap('14b-fix');
  await page.locator('.fix input').fill('0501118888'); await btn(t.upd).click(); await page.locator('.alert').waitFor({ state: 'detached' });
  // US-15 to US-17: qattah.
  await go('/q/demo-qattah'); await page.locator('.pot-cols form input').first().fill(lang === 'ar' ? 'منى' : 'Mona'); await page.locator('.pot-cols form .btn').click(); await page.locator('.wishes li', { hasText: /منى|Mona/ }).first().waitFor(); await snap('15-qattah');
  await go('/qattah'); await page.locator('form').waitFor(); await snap('16-new-qattah');
  // US-24: after all of that, the books balance.
  await go('/partners'); await btn(/Avalan operations|عمليات أفالان/).click(); await page.locator('.verdict[data-ok]').waitFor(); await snap('17-ops');
  // US-26: two years on, what was never spent becomes income and the books still balance.
  await go('/sandbox'); await btn(/2 years|سنتين/).click(); await page.waitForFunction(() => /2028|2029/.test(document.querySelector('.clock').textContent));
  await go(track); await page.getByText(/Good until|صالحة حتى/).waitFor();
  await go('/partners'); await btn(/Avalan operations|عمليات أفالان/).click(); await page.locator('.verdict[data-ok]').waitFor(); await page.getByText(/expired unclaimed|انتهت ولم تُستلم/).waitFor(); await snap('18-expired');
  assert.deepEqual(errors, []); assert.deepEqual(a11y, []); console.log(`${lang} ${viewport.width}px: whole loop passed`); await ctx.close();
}
const plans = [['ar', { width: 390, height: 844 }, 8791], ['en', { width: 1440, height: 900 }, 8792]];
const results = await Promise.allSettled(plans.map(async ([lang, viewport, port]) => {
  const s = given ? { base: given, stop() {} } : await server(port);
  try { await loop(lang, viewport, s.base); } finally { s.stop(); }
}));
await browser.close();
for (const r of results) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
