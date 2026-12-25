import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { DAY, MAX_GIFT, MAX_RECIPIENTS, MIN_GIFT, MIN_SHARE, OCCASIONS, PAY_METHODS, hasLink, isPlainName, latinDigits, normalisePhone, riyadhToEpoch } from '../shared/rules.ts';
import * as auth from './auth.ts';
import * as biz from './business.ts';
import { AppError, type Ctx, now } from './ctx.ts';
import * as gifts from './gifts.ts';
import { quietly } from './payments.ts';
import * as pots from './pots.ts';
import * as shops from './shops.ts';

const text = (max: number) => z.string().trim().max(max);
/** Names go into messages people trust, so they cannot carry links, numbers to call or line breaks. */
const name = text(60).min(1).refine(isPlainName);
const phone = z.string().max(30).transform((s, k) => normalisePhone(s) ?? (k.addIssue({ code: 'custom', message: 'phone' }), z.NEVER));
const digits = (n: number) => z.string().max(40).transform(latinDigits).pipe(z.string().regex(new RegExp(`^\\d{${n}}$`)));
const money = (min: number, max: number) => z.number().int().min(min).max(max);
const occasion = z.enum(OCCASIONS), method = z.enum(PAY_METHODS), lang = z.enum(['ar', 'en']);
const idem = z.string().regex(/^[\w-]{16,64}$/);
const when = z.string().transform((s, k) => { const t = riyadhToEpoch(s); return Number.isNaN(t) ? (k.addIssue({ code: 'custom', message: 'time' }), z.NEVER) : t; });

/**
 * The whole API. `transport` is "cookie" on a server and "header" in the browser demo, where cookies are not available.
 */
export function createApp(c: Ctx, opts: { transport: 'cookie' | 'header'; secure?: boolean; from?: (x: Context) => string }) {
  const app = new Hono().basePath('/api');
  const token = (x: Context) => (opts.transport === 'cookie' ? getCookie(x, 'avalan_session') : x.req.header('x-session'));
  const session = (x: Context) => auth.readSession(c, token(x));
  const manageKey = (x: Context) => x.req.header('x-manage-key');
  const viewKey = (x: Context) => x.req.header('x-view-key');
  const from = (x: Context) => opts.from?.(x) ?? 'local';
  /** What was asked for, without how it is paid, so a retry matches and an edit does not. */
  const print = (o: Record<string, unknown>) => { const { idem: _i, method: _m, simulateDecline: _s, ...rest } = o; return c.vault.digest(JSON.stringify(rest)); };
  const p = (x: Context, k: string) => x.req.param(k)!;
  const signedIn = (x: Context, t: string) => {
    if (opts.transport === 'header') return x.json({ session: t });
    setCookie(x, 'avalan_session', t, { httpOnly: true, sameSite: 'Lax', path: '/', secure: opts.secure, maxAge: 7 * 86_400 });
    return x.json({});
  };
  async function body<T extends z.ZodType>(x: Context, schema: T): Promise<z.output<T>> {
    // JSON only: a cross-site form cannot send it without a preflight, which we never allow.
    if (!x.req.header('content-type')?.startsWith('application/json')) throw new AppError('bad_request', 400);
    const r = schema.safeParse(await x.req.json().catch(() => null));
    if (!r.success) throw new AppError('invalid', 422, { fields: r.error.issues.map((i) => i.path.join('.')) });
    return r.data;
  }

  /** The request is already recorded, so trouble in the queue must not make it look as if it failed. */
  const soon = () => quietly('queue', () => gifts.tick(c));

  app.use('*', bodyLimit({ maxSize: 512 * 1024 }));
  app.use('*', async (x, next) => { await next(); x.header('cache-control', 'no-store'); });
  app.onError((e, x) => {
    if (e instanceof AppError) return x.json({ error: e.code, detail: e.detail ?? null }, e.status);
    console.error(e);
    return x.json({ error: 'server_error', detail: null }, 500);
  });
  app.notFound((x) => x.json({ error: 'not_found', detail: null }, 404));

  app.get('/catalogue', (x) => x.json({
    now: now(c), sandbox: c.sandbox,
    shops: c.db.all('SELECT id, name_ar ar, name_en en, category, about_ar aboutAr, about_en aboutEn, min FROM merchants WHERE active=1 ORDER BY rowid'),
  }));

  /* Sending and tracking */
  const gift = z.object({ name, phone, amount: money(MIN_GIFT, MAX_GIFT) });
  app.post('/orders', async (x) => {
    const b = await body(x, z.object({
      idem, payerName: name, payerPhone: phone, method, simulateDecline: z.boolean().optional(), lang, occasion, message: text(400), merchantId: z.string().min(1).nullish(), sendAt: when.nullish(),
      gifts: z.array(gift).min(1).max(MAX_RECIPIENTS),
    }));
    const sendAt = b.sendAt ?? now(c);
    const o = await gifts.buy(c, { ...b, print: print(b), simulateDecline: c.sandbox && b.simulateDecline, gifts: b.gifts.map((g) => ({ ...g, merchantId: b.merchantId, occasion: b.occasion, message: b.message, lang: b.lang, sendAt })) });
    await soon();
    return x.json(o);
  });
  app.get('/orders/:token', (x) => x.json(gifts.track(c, p(x, 'token'), manageKey(x), session(x))));
  app.post('/orders/:token/gifts/:id/number', async (x) => {
    const b = await body(x, z.object({ phone }));
    gifts.changeNumber(c, p(x, 'token'), p(x, 'id'), b.phone, manageKey(x), session(x));
    await soon();
    return x.json({});
  });
  app.post('/orders/:token/gifts/:id/time', async (x) => {
    const b = await body(x, z.object({ sendAt: when }));
    gifts.reschedule(c, p(x, 'token'), p(x, 'id'), b.sendAt, manageKey(x), session(x));
    return x.json({});
  });
  app.post('/orders/:token/gifts/:id/resend', async (x) => {
    await body(x, z.object({}));
    gifts.resend(c, p(x, 'token'), p(x, 'id'), manageKey(x), session(x));
    await soon();
    return x.json({});
  });
  app.post('/orders/:token/gifts/:id/cancel', async (x) => {
    await body(x, z.object({}));
    gifts.cancel(c, p(x, 'token'), p(x, 'id'), manageKey(x), session(x));
    return x.json({});
  });

  /* Receiving */
  app.get('/g/:token', (x) => x.json(gifts.receive(c, p(x, 'token'), viewKey(x))));
  app.post('/g/:token/open', async (x) => x.json(gifts.openGift(c, p(x, 'token'), (await body(x, z.object({ last4: digits(4) }))).last4)));
  app.post('/g/:token/claim', async (x) => {
    const b = await body(x, z.object({ parts: z.array(z.object({ merchantId: z.string(), amount: money(1, MAX_GIFT) })).min(1) }));
    gifts.claim(c, p(x, 'token'), viewKey(x), b.parts);
    return x.json({});
  });
  app.post('/g/:token/thanks', async (x) => { gifts.thank(c, p(x, 'token'), viewKey(x), (await body(x, z.object({ text: text(280).min(1).refine((s) => !hasLink(s)) }))).text); return x.json({}); });

  /* Qattah */
  app.post('/pots', async (x) => {
    const b = await body(x, z.object({ title: name, occasion, forName: name, forPhone: phone, organiserName: name, organiserPhone: phone, target: money(MIN_GIFT, MAX_GIFT), closesAt: when }));
    return x.json(pots.openPot(c, b));
  });
  app.get('/pots/:token', (x) => x.json(pots.viewPot(c, p(x, 'token'), manageKey(x), session(x))));
  app.post('/pots/:token/shares', async (x) => {
    const b = await body(x, z.object({ idem, name, wish: text(200), amount: money(MIN_SHARE, MAX_GIFT), method, simulateDecline: z.boolean().optional() }));
    await pots.chipIn(c, p(x, 'token'), { ...b, print: print({ ...b, pot: p(x, 'token') }), simulateDecline: c.sandbox && b.simulateDecline });
    return x.json({});
  });
  app.post('/pots/:token/send', async (x) => {
    const b = await body(x, z.object({ message: text(400), lang }));
    const o = pots.sendPot(c, p(x, 'token'), b.message, b.lang, manageKey(x), session(x));
    await soon();
    return x.json(o);
  });
  app.post('/pots/:token/cancel', async (x) => { await body(x, z.object({})); pots.cancelPot(c, p(x, 'token'), manageKey(x), session(x)); return x.json({}); });

  /* Signing in */
  app.post('/otp', async (x) => { auth.requestOtp(c, (await body(x, z.object({ phone }))).phone, from(x)); await soon(); return x.json({}); });
  app.post('/otp/verify', async (x) => { const b = await body(x, z.object({ phone, code: digits(6) })); return signedIn(x, auth.verifyOtp(c, b.phone, b.code)); });
  app.post('/staff/login', async (x) => { const b = await body(x, z.object({ email: text(120), password: z.string().max(200) })); return signedIn(x, auth.staffLogin(c, b.email, b.password, from(x))); });
  app.post('/logout', (x) => { auth.closeSession(c, token(x)); if (opts.transport === 'cookie') deleteCookie(x, 'avalan_session', { path: '/' }); return x.json({}); });
  app.get('/me', (x) => {
    const s = session(x);
    return x.json({ phone: s.phone ?? null, staff: s.staff ? { ar: s.staff.name_ar, en: s.staff.name_en, role: s.staff.role, merchantId: s.staff.merchant_id } : null });
  });
  app.get('/mine', (x) => {
    const s = session(x);
    if (!s.phone) throw new AppError('sign_in', 401);
    return x.json({
      phone: s.phone,
      orders: c.db.all<{ id: string; token: string; total: number; created_at: number; kind: string }>('SELECT * FROM orders WHERE payer_phone=? ORDER BY created_at DESC, rowid DESC LIMIT 100', s.phone)
        .map((o) => ({ token: o.token, total: o.total, at: o.created_at, kind: o.kind, gifts: c.db.all('SELECT name, status, occasion FROM gifts WHERE order_id=? ORDER BY rowid', o.id) })),
      pots: c.db.all('SELECT token, title, status FROM pots WHERE organiser_phone=? ORDER BY created_at DESC, rowid DESC LIMIT 50', s.phone),
    });
  });

  /* Business */
  const team = (x: Context) => auth.requireStaff(session(x), 'maker', 'approver');
  const approver = (x: Context) => auth.requireStaff(session(x), 'approver');
  app.get('/biz', (x) => x.json(biz.overview(c, team(x))));
  app.post('/biz/check', async (x) => { team(x); const { rows, ...k } = biz.checkCsv((await body(x, z.object({ csv: z.string() }))).csv); return x.json({ ...k, preview: rows.slice(0, 5) }); });
  app.post('/biz/batches', async (x) => {
    const s = team(x), b = await body(x, z.object({ title: name, occasion, message: text(400), sendAt: when.nullish(), csv: z.string() }));
    return x.json(biz.submitBatch(c, s, { ...b, sendAt: b.sendAt ?? now(c) }));
  });
  app.get('/biz/batches/:id', (x) => x.json(biz.batchDetail(c, team(x), p(x, 'id'))));
  app.post('/biz/batches/:id/decide', async (x) => {
    const s = approver(x);
    biz.decideBatch(c, s, p(x, 'id'), (await body(x, z.object({ approve: z.boolean() }))).approve);
    await soon();
    return x.json({});
  });

  app.post('/biz/batches/:id/gifts/:gift', async (x) => {
    const s = approver(x), b = await body(x, z.object({ action: z.enum(['number', 'resend', 'cancel']), phone: phone.optional() }));
    biz.fixGift(c, s, p(x, 'id'), p(x, 'gift'), b);
    await soon();
    return x.json({});
  });

  /* Shops and operations */
  const till = (x: Context) => auth.requireStaff(session(x), 'cashier');
  const ops = (x: Context) => auth.requireStaff(session(x), 'ops');
  app.get('/till', (x) => x.json(shops.shopSummary(c, till(x))));
  app.post('/till/check', async (x) => { const s = till(x); return x.json(shops.checkCode(c, s, (await body(x, z.object({ code: text(40) }))).code)); });
  app.post('/till/redeem', async (x) => { const s = till(x); return x.json(shops.redeem(c, s, await body(x, z.object({ code: text(40), amount: money(1, MAX_GIFT), idem })))); });
  app.get('/ops', (x) => { ops(x); return x.json(shops.opsView(c)); });
  app.post('/ops/settle', async (x) => { const s = ops(x); shops.settle(c, s, (await body(x, z.object({ merchantId: z.string() }))).merchantId); return x.json({}); });

  /* Only in the sandbox: read the messages that would have been sent, add company funds, move the clock. */
  if (c.sandbox) {
    app.get('/sandbox/messages', (x) => x.json(c.db.all<{ body: string; link: string | null }>('SELECT id, phone, channel, kind, body, link, status, at FROM outbox ORDER BY id DESC LIMIT 60')
      .map((m) => ({ ...m, body: c.vault.open(m.body), link: m.link && c.vault.open(m.link) }))));
    app.post('/sandbox/advance', async (x) => {
      const b = await body(x, z.object({ days: z.number().int().min(1).max(800) }));
      // Walk day by day so reminders and returns happen in the order they really would.
      for (let i = 0; i < b.days; i++) { c.clockOffset += DAY; await run(c); }
      return x.json({ now: now(c) });
    });
    app.post('/sandbox/topup', async (x) => { const s = approver(x); biz.topUp(c, s, (await body(x, z.object({ amount: money(100_00, 1_000_000_00) }))).amount); return x.json({}); });
  }
  return app;
}

/** Everything the clock does. */
export async function run(c: Ctx) { await gifts.tick(c); await pots.closeForgottenPots(c); }
