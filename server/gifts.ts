import {
  DAY, type GiftStatus, MAX_AHEAD_DAYS, MAX_SHOPS_PER_GIFT, type Occasion, type PayMethod, REMINDER_DAYS, validUntil,
} from '../shared/rules.ts';
import type { Session } from './auth.ts';
import { AppError, type Ctx, clearLimit, limit, newId, newSecret, now } from './ctx.ts';
import { type Line, post } from './ledger.ts';
import { type OutboxRow, giftMessage, tellPayer } from './messages.ts';
import { alreadyUsed, backoff, payFor, payRefunds, quietly, refund, sweep } from './payments.ts';
import { randomDigits } from './vault.ts';

export interface Order { id: string; token: string; manage_hash: string; kind: 'personal' | 'qattah' | 'business'; payer_name: string; payer_phone: string | null; org_id: string | null; pot_id: string | null; batch_id: string | null; total: number; payment_ref: string | null; created_at: number }
export interface Gift { id: string; order_id: string; token_enc: string; misses: number; name: string; phone: string; amount: number; merchant_id: string | null; occasion: Occasion; message: string; lang: 'ar' | 'en'; status: GiftStatus; send_at: number; expires_at: number; reminders: number; view_hash: string | null; thanks: string | null; created_at: number }
export interface NewGift { name: string; phone: string; amount: number; merchantId?: string | null; occasion: Occasion; message: string; lang: 'ar' | 'en'; sendAt: number }

const event = (c: Ctx, giftId: string, type: string, detail: string | null = null) => c.db.insert('events', { gift_id: giftId, type, detail, at: now(c) });
const orderOf = (c: Ctx, g: Gift) => c.db.get<Order>('SELECT * FROM orders WHERE id=?', g.order_id)!;
const link = (c: Ctx, token = newSecret()) => ({ token_hash: c.vault.digest(`link:${token}`), token_enc: c.vault.seal(token) });
/** A replaced link locks out whoever held the old one. */
function newLink(c: Ctx, id: string) {
  const k = link(c);
  c.db.run('UPDATE gifts SET token_hash=?, token_enc=?, view_hash=NULL, misses=0 WHERE id=?', k.token_hash, k.token_enc, id);
  clearLimit(c, `last4:${id}`);
  return c.db.get<Gift>('SELECT * FROM gifts WHERE id=?', id)!;
}
/** Dates have a horizon, so money is never parked for good. */
export function checkTime(c: Ctx, at: number, days = MAX_AHEAD_DAYS) {
  if (at < now(c) - 5 * 60_000) throw new AppError('time_in_past');
  if (at > now(c) + days * DAY) throw new AppError('time_too_far', 422, { days });
}
const inList = (s: readonly GiftStatus[]) => s.map((x) => `'${x}'`).join(',');

/** Moves a gift only if it is still in one of the expected states. Returns false if something else got there first. */
function move(c: Ctx, id: string, from: readonly GiftStatus[], to: GiftStatus) {
  return c.db.run(`UPDATE gifts SET status=? WHERE id=? AND status IN (${inList(from)})`, to, id) === 1;
}
export const LIVE = ['scheduled', 'sent', 'delivered', 'failed', 'opened'] as const satisfies readonly GiftStatus[];

/** Records an order and its gifts. The caller posts the money and owns the transaction. */
export function createOrder(c: Ctx, o: { kind: Order['kind']; idem: string; payerName: string; payerPhone?: string | null; orgId?: string; potId?: string; batchId?: string; paymentRef?: string; gifts: NewGift[] }) {
  const id = newId('ord'), token = newSecret(), manageKey = newSecret(), t = now(c);
  c.db.insert('orders', {
    id, token, manage_hash: c.vault.digest(manageKey), idem: o.idem, kind: o.kind, payer_name: o.payerName, payer_phone: o.payerPhone ?? null, org_id: o.orgId ?? null,
    pot_id: o.potId ?? null, batch_id: o.batchId ?? null, total: o.gifts.reduce((s, g) => s + g.amount, 0), payment_ref: o.paymentRef ?? null, created_at: t,
  });
  for (const g of o.gifts) {
    const gid = newId('gft');
    c.db.insert('gifts', {
      id: gid, order_id: id, ...link(c), name: g.name, phone: g.phone, amount: g.amount, merchant_id: g.merchantId ?? null,
      occasion: g.occasion, message: g.message, lang: g.lang, status: 'scheduled', send_at: Math.max(g.sendAt, t), expires_at: validUntil(Math.max(g.sendAt, t)), created_at: t,
    });
    event(c, gid, 'paid');
  }
  return { token, manageKey };
}

export function checkShop(c: Ctx, id: string, amount: number) {
  const m = c.db.get<{ min: number }>('SELECT min FROM merchants WHERE id=? AND active=1', id);
  if (!m) throw new AppError('unknown_shop');
  if (amount < m.min) throw new AppError('below_shop_minimum', 422, { shop: id, min: m.min });
}

/** US-01 to US-05. Charges first with the caller's idempotency key, then records everything at once. */
export async function buy(c: Ctx, r: { idem: string; print: string; payerName: string; payerPhone: string; method: PayMethod; simulateDecline?: boolean; gifts: NewGift[] }) {
  // A replay must prove it is the same buyer, and gets a fresh manage key because only the hash is stored.
  const replay = () => {
    const o = c.db.get<Order>('SELECT * FROM orders WHERE idem=?', `order:${r.idem}`)!;
    const manageKey = newSecret();
    c.db.run('UPDATE orders SET manage_hash=? WHERE id=?', c.vault.digest(manageKey), o.id);
    return { token: o.token, manageKey };
  };
  if (alreadyUsed(c, 'order', r.idem, r.print)) return replay();
  for (const g of r.gifts) {
    if (g.merchantId != null) checkShop(c, g.merchantId, g.amount);
    checkTime(c, g.sendAt);
  }
  const total = r.gifts.reduce((s, g) => s + g.amount, 0);
  return payFor(c, { purpose: 'order', idem: r.idem, print: r.print, amount: total, method: r.method, simulateDecline: r.simulateDecline }, (ref) => {
    const o = createOrder(c, { kind: 'personal', idem: `order:${r.idem}`, payerName: r.payerName, payerPhone: r.payerPhone, paymentRef: ref, gifts: r.gifts });
    post(c, 'gift paid', o.token, [['cash', total], ['gifts_owed', -total]]);
    return o;
  }, replay);
}

/* ---------- The sender's side ---------- */

export const canManage = (c: Ctx, o: Order, key: string | undefined, s: Session) =>
  (!!key && c.vault.digest(key) === o.manage_hash) || (!!s.phone && s.phone === o.payer_phone) || (o.kind === 'business' && !!s.staff?.org_id && s.staff.org_id === o.org_id && s.staff.role === 'approver');

export function track(c: Ctx, token: string, key: string | undefined, s: Session) {
  const o = c.db.get<Order>('SELECT * FROM orders WHERE token=?', token);
  if (!o || o.kind === 'business') throw new AppError('not_found', 404);
  const manage = canManage(c, o, key, s);
  const gifts = c.db.all<Gift>('SELECT * FROM gifts WHERE order_id=? ORDER BY rowid', o.id).map((g) => ({
    id: g.id, name: g.name, phone: manage ? g.phone : null, last4: manage ? g.phone.slice(-4) : null, amount: g.amount, merchantId: g.merchant_id, occasion: g.occasion, message: g.message,
    status: g.status, sendAt: g.send_at, expiresAt: g.expires_at, thanks: g.thanks,
    events: c.db.all<{ type: string; detail: string | null; at: number }>('SELECT type, detail, at FROM events WHERE gift_id=? ORDER BY id', g.id),
  }));
  return { kind: o.kind, payerName: o.payer_name, total: o.total, createdAt: o.created_at, canManage: manage, gifts };
}

function managed(c: Ctx, token: string, giftId: string, key: string | undefined, s: Session) {
  const o = c.db.get<Order>('SELECT * FROM orders WHERE token=?', token);
  const g = o && c.db.get<Gift>('SELECT * FROM gifts WHERE id=? AND order_id=?', giftId, o.id);
  if (!o || !g) throw new AppError('not_found', 404);
  if (!canManage(c, o, key, s)) throw new AppError('not_yours', 403);
  if (g.status === 'claimed') throw new AppError('already_claimed', 409);
  if (g.status === 'returned') throw new AppError('already_returned', 409);
  if (g.status === 'expired' || g.expires_at <= now(c)) throw new AppError('gift_expired', 409);
  return g;
}
type Key = string | undefined;

/** US-07. A new number means a new link: whoever had the old one is locked out. */
export function changeNumber(c: Ctx, token: string, giftId: string, phone: string, key: Key, s: Session) {
  const g = managed(c, token, giftId, key, s);
  c.db.tx(() => {
    c.db.run(`UPDATE outbox SET status='cancelled' WHERE gift_id=? AND status='queued'`, g.id);
    c.db.run(`UPDATE gifts SET phone=?, reminders=0, status='scheduled', send_at=MAX(send_at,?) WHERE id=?`, phone, now(c), g.id);
    newLink(c, g.id);
    event(c, g.id, 'number_changed');
  });
}
export function reschedule(c: Ctx, token: string, giftId: string, at: number, key: Key, s: Session) {
  const g = managed(c, token, giftId, key, s);
  if (g.status !== 'scheduled') throw new AppError('already_sent', 409);
  checkTime(c, at);
  c.db.tx(() => { c.db.run('UPDATE gifts SET send_at=?, expires_at=? WHERE id=?', at, validUntil(at), g.id); event(c, g.id, 'rescheduled'); });
}
export function resend(c: Ctx, token: string, giftId: string, key: Key, s: Session) {
  const g = managed(c, token, giftId, key, s);
  if (g.status === 'scheduled') throw new AppError('not_sent_yet', 409);
  limit(c, `resend:${g.id}`, 3, DAY);
  c.db.tx(() => {
    if (g.status === 'failed') c.db.run(`UPDATE gifts SET status='sent' WHERE id=?`, g.id);
    const fresh = g.misses >= MAX_MISSES ? newLink(c, g.id) : g;
    giftMessage(c, { ...fresh, sender: orderOf(c, g).payer_name }, 'gift');
    event(c, g.id, 'resent');
  });
}
export function cancel(c: Ctx, token: string, giftId: string, key: Key, s: Session) {
  returnGift(c, managed(c, token, giftId, key, s));
}

/** US-08, US-17, US-21. Puts the money back where it came from. */
function returnGift(c: Ctx, g: Gift) {
  c.db.tx(() => {
    if (!move(c, g.id, LIVE, 'returned')) throw new AppError('already_claimed', 409);
    c.db.run(`UPDATE outbox SET status='cancelled' WHERE gift_id=? AND status='queued'`, g.id);
    const o = orderOf(c, g);
    let back: Line = ['refunds_owed', -g.amount];
    if (o.kind === 'business') back = [`org:${o.org_id}`, -g.amount];
    else if (o.kind === 'qattah') refundShares(c, o.pot_id!);
    else refund(c, o.payment_ref!, g.amount);
    post(c, 'gift returned', g.id, [['gifts_owed', g.amount], back]);
    event(c, g.id, 'returned');
  });
}
/** US-09. The expiry date is shown before payment, in the message, and on every page about the gift. Unspent money becomes income here and nowhere else. */
function expireGift(c: Ctx, g: Gift) {
  if (!move(c, g.id, LIVE, 'expired')) return;
  c.db.run(`UPDATE outbox SET status='cancelled' WHERE gift_id=? AND status='queued'`, g.id);
  post(c, 'gift expired', g.id, [['gifts_owed', g.amount], ['expired', -g.amount]]);
  event(c, g.id, 'expired');
}
function expireCard(c: Ctx, k: { id: string; balance: number }) {
  if (!c.db.run('UPDATE cards SET expired=balance, balance=0 WHERE id=? AND balance=?', k.id, k.balance)) return;
  post(c, 'card expired', k.id, [['cards_owed', k.balance], ['expired', -k.balance]]);
}
export function refundShares(c: Ctx, potId: string) {
  for (const s of c.db.all<{ id: string; payment_ref: string; amount: number }>('SELECT id, payment_ref, amount FROM shares WHERE pot_id=? AND refunded=0', potId)) {
    refund(c, s.payment_ref, s.amount);
    c.db.run('UPDATE shares SET refunded=1 WHERE id=?', s.id);
  }
}

/* ---------- The recipient's side ---------- */

const giftByToken = (c: Ctx, token: string) => {
  const g = c.db.get<Gift>('SELECT * FROM gifts WHERE token_hash=?', c.vault.digest(`link:${token}`));
  if (!g) throw new AppError('not_found', 404);
  return g;
};
const canView = (c: Ctx, g: Gift, key: Key) => !!key && !!g.view_hash && c.vault.digest(key) === g.view_hash;

/** Wrong guesses a link survives in its whole life. After that it must be sent again. */
const MAX_MISSES = 20;
/** US-11. Before the check, only the sender's name and occasion are shown. */
export function receive(c: Ctx, token: string, key: Key) {
  const g = giftByToken(c, token), o = orderOf(c, g);
  const open = { sender: o.payer_name, name: g.name, occasion: g.occasion, group: o.kind === 'qattah', returned: g.status === 'returned', expired: g.status === 'expired', gift: null };
  if (open.returned || open.expired || !canView(c, g, key)) return open;
  const cards = c.db.all<{ id: string; merchant_id: string; amount: number; balance: number; expired: number; code_enc: string; expires_at: number }>('SELECT * FROM cards WHERE gift_id=? ORDER BY rowid', g.id);
  return {
    ...open,
    gift: {
      amount: g.amount, message: g.message, merchantId: g.merchant_id, claimed: g.status === 'claimed', thanks: g.thanks, sentAt: g.send_at, expiresAt: g.expires_at,
      wishes: o.pot_id ? c.db.all<{ name: string; wish: string }>('SELECT name, wish FROM shares WHERE pot_id=? ORDER BY at, rowid', o.pot_id) : [],
      cards: cards.map((k) => ({ id: k.id, merchantId: k.merchant_id, amount: k.amount, balance: k.balance, expired: k.expires_at <= now(c), code: c.vault.open(k.code_enc), expiresAt: k.expires_at })),
    },
  };
}
export function openGift(c: Ctx, token: string, last4: string) {
  const g = giftByToken(c, token);
  if (g.status === 'returned') throw new AppError('already_returned', 409);
  if (g.status === 'expired' || (g.status !== 'claimed' && g.expires_at <= now(c))) throw new AppError('gift_expired', 409);
  limit(c, `last4:${g.id}`, 5, 15 * 60_000);
  if (g.misses >= MAX_MISSES) throw new AppError('link_locked', 429);
  if (g.phone.slice(-4) !== last4) {
    c.db.run('UPDATE gifts SET misses=misses+1 WHERE id=?', g.id);
    if (g.misses + 1 === MAX_MISSES) { const o = orderOf(c, g); tellPayer(c, o.payer_phone, 'locked', `حاول شخص فتح هدية ${g.name} مرات كثيرة فأوقفنا الرابط. أعد إرسالها ليصل رابط جديد:`, `/t/${o.token}`); }
    throw new AppError('wrong_digits', 401);
  }
  clearLimit(c, `last4:${g.id}`);
  // Keep one stable key per link, so opening on a second device does not sign out the first.
  const key = c.vault.digest(`view:${token}`);
  c.db.tx(() => {
    c.db.run('UPDATE gifts SET view_hash=? WHERE id=?', c.vault.digest(key), g.id);
    if (move(c, g.id, ['scheduled', 'sent', 'delivered', 'failed'], 'opened')) event(c, g.id, 'opened');
  });
  return { viewKey: key };
}
const verified = (c: Ctx, token: string, key: Key) => {
  const g = giftByToken(c, token);
  if (!canView(c, g, key)) throw new AppError('verify_first', 401);
  return g;
};

/** US-12. Turns the gift into one card per shop. */
export function claim(c: Ctx, token: string, key: Key, parts: { merchantId: string; amount: number }[]) {
  const g = verified(c, token, key);
  if (parts.length < 1 || parts.length > MAX_SHOPS_PER_GIFT || new Set(parts.map((p) => p.merchantId)).size !== parts.length) throw new AppError('bad_split');
  if (parts.reduce((s, p) => s + p.amount, 0) !== g.amount) throw new AppError('split_must_match');
  for (const p of parts) checkShop(c, p.merchantId, p.amount);
  if (g.expires_at <= now(c)) throw new AppError(g.status === 'returned' ? 'already_returned' : g.status === 'claimed' ? 'already_claimed' : 'gift_expired', 409);
  c.db.tx(() => {
    if (!move(c, g.id, ['opened'], 'claimed')) throw new AppError(g.status === 'returned' ? 'already_returned' : 'already_claimed', 409);
    for (const p of parts) {
      const code = randomDigits(12);
      c.db.insert('cards', {
        id: newId('crd'), gift_id: g.id, merchant_id: p.merchantId, amount: p.amount, balance: p.amount,
        code_enc: c.vault.seal(code), code_hash: c.vault.digest(`code:${code}`), expires_at: g.expires_at,
      });
    }
    post(c, 'gift claimed', g.id, [['gifts_owed', g.amount], ['cards_owed', -g.amount]]);
    event(c, g.id, 'claimed');
  });
}
export function thank(c: Ctx, token: string, key: Key, text: string) {
  const g = verified(c, token, key);
  c.db.tx(() => {
    if (!c.db.run('UPDATE gifts SET thanks=? WHERE id=? AND thanks IS NULL', text, g.id)) throw new AppError('already_thanked', 409);
    event(c, g.id, 'thanked');
    const o = orderOf(c, g);
    tellPayer(c, o.payer_phone, 'thanks', `رسالة شكر من ${g.name}: ${text}`, `/t/${o.token}`);
  });
}

/* ---------- The clock: sending, retrying, reminding, expiring ---------- */

const MAX_SENDS = 8;
let running = false;
/** Safe to call as often as you like. Each item stands alone: one that fails is logged and tried again later. */
export async function tick(c: Ctx) {
  if (running) return;
  running = true;
  try {
    const t = now(c), each = async (what: string, gifts: Gift[], fn: (g: Gift) => void) => { for (const g of gifts) await quietly(`${what} ${g.id}`, () => c.db.tx(() => fn(g))); };
    await each('sending', c.db.all<Gift>(`SELECT * FROM gifts WHERE status='scheduled' AND send_at<=? ORDER BY send_at LIMIT 500`, t), (g) => {
      if (!move(c, g.id, ['scheduled'], 'sent')) return;
      giftMessage(c, { ...g, sender: orderOf(c, g).payer_name }, 'gift');
      event(c, g.id, 'sent');
    });
    for (const [i, days] of REMINDER_DAYS.entries())
      await each('reminding', c.db.all<Gift>(`SELECT * FROM gifts WHERE status IN ('delivered','opened') AND reminders=? AND send_at<=?`, i, t - days * DAY), (g) => {
        giftMessage(c, { ...g, sender: orderOf(c, g).payer_name }, 'reminder');
        c.db.run('UPDATE gifts SET reminders=reminders+1 WHERE id=?', g.id);
        event(c, g.id, 'reminded');
      });
    await each('expiring', c.db.all<Gift>(`SELECT * FROM gifts WHERE status IN (${inList(LIVE)}) AND expires_at<=?`, t), (g) => expireGift(c, g));
    for (const k of c.db.all<{ id: string; balance: number }>('SELECT id, balance FROM cards WHERE balance>0 AND expires_at<=?', t)) await quietly(`expiring ${k.id}`, () => c.db.tx(() => expireCard(c, k)));
    await sweep(c);
    await payRefunds(c);
    await sendMessages(c, t);
  } finally { running = false; }
}
async function sendMessages(c: Ctx, t: number) {
  // SMS fallbacks are queued while this runs, so go round until nothing is due.
  for (let batch: OutboxRow[]; (batch = c.db.all<OutboxRow>(`SELECT * FROM outbox WHERE status='queued' AND next_at<=? ORDER BY id LIMIT 200`, t)).length; ) {
    for (const m of batch) {
      let delivered = false;
      const answered = await quietly(`message ${m.id}`, async () => { ({ delivered } = await c.messaging.send({ channel: m.channel, phone: m.phone, body: c.vault.open(m.body), idem: `msg_${m.id}` })); });
      if (!answered && m.attempts + 1 < MAX_SENDS) { c.db.run('UPDATE outbox SET attempts=attempts+1, next_at=? WHERE id=?', now(c) + backoff(m.attempts), m.id); continue; }
      c.db.tx(() => settleMessage(c, m, delivered));
    }
  }
}
function settleMessage(c: Ctx, m: OutboxRow, delivered: boolean) {
  // The number may have changed while the provider was answering.
  if (!c.db.run(`UPDATE outbox SET status=? WHERE id=? AND status='queued'`, delivered ? 'delivered' : 'failed', m.id)) return;
  if (!c.sandbox) c.db.run(`UPDATE outbox SET body='', link=NULL WHERE id=?`, m.id);
  if (!m.gift_id) return;
  const g = c.db.get<Gift>('SELECT * FROM gifts WHERE id=?', m.gift_id)!;
  if (delivered) {
    if (move(c, g.id, ['sent', 'failed'], 'delivered')) event(c, g.id, 'delivered', m.channel);
  } else if (m.channel === 'whatsapp') {
    const o = orderOf(c, g);
    giftMessage(c, { ...g, sender: o.payer_name }, m.kind === 'reminder' ? 'reminder' : 'gift', 'sms');
  } else if (move(c, g.id, ['sent'], 'failed')) {
    const o = orderOf(c, g);
    event(c, g.id, 'failed');
    tellPayer(c, o.payer_phone, 'failed', `لم نتمكن من توصيل هديتك إلى ${g.name}. تأكد من الرقم وصحّحه من هنا:`, `/t/${o.token}`);
  }
}
