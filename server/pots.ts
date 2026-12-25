import { DAY, MAX_GIFT, MIN_GIFT, type Occasion, POT_GRACE_DAYS, type PayMethod } from '../shared/rules.ts';
import type { Session } from './auth.ts';
import { AppError, type Ctx, newId, newSecret, now } from './ctx.ts';
import { createOrder, refundShares } from './gifts.ts';
import { post } from './ledger.ts';
import { tellPayer } from './messages.ts';

interface Pot { id: string; token: string; manage_hash: string; title: string; occasion: Occasion; for_name: string; for_phone: string; organiser_name: string; organiser_phone: string; target: number; closes_at: number; status: 'open' | 'sent' | 'cancelled'; created_at: number }
const find = (c: Ctx, token: string) => {
  const p = c.db.get<Pot>('SELECT * FROM pots WHERE token=?', token);
  if (!p) throw new AppError('not_found', 404);
  return p;
};
const total = (c: Ctx, id: string) => c.db.get<{ s: number }>('SELECT COALESCE(SUM(amount),0) s FROM shares WHERE pot_id=? AND refunded=0', id)!.s;
const isOrganiser = (c: Ctx, p: Pot, key: string | undefined, s: Session) => (!!key && c.vault.digest(key) === p.manage_hash) || (!!s.phone && s.phone === p.organiser_phone);

export function openPot(c: Ctx, r: { title: string; occasion: Occasion; forName: string; forPhone: string; organiserName: string; organiserPhone: string; target: number; closesAt: number }) {
  if (r.closesAt <= now(c)) throw new AppError('time_in_past');
  const token = newSecret(), manageKey = newSecret();
  c.db.insert('pots', {
    id: newId('pot'), token, manage_hash: c.vault.digest(manageKey), title: r.title, occasion: r.occasion, for_name: r.forName, for_phone: r.forPhone,
    organiser_name: r.organiserName, organiser_phone: r.organiserPhone, target: r.target, closes_at: r.closesAt, created_at: now(c),
  });
  return { token, manageKey };
}

/** US-16. The group sees names and wishes. Only the organiser sees who paid how much. */
export function viewPot(c: Ctx, token: string, key: string | undefined, s: Session) {
  const p = find(c, token), organiser = isOrganiser(c, p, key, s);
  const order = c.db.get<{ token: string }>('SELECT token FROM orders WHERE pot_id=?', p.id);
  return {
    title: p.title, occasion: p.occasion, forName: p.for_name, organiser: p.organiser_name, target: p.target, collected: total(c, p.id), closesAt: p.closes_at,
    status: p.status === 'open' && p.closes_at <= now(c) ? 'closed' : p.status, isOrganiser: organiser, track: organiser ? order?.token ?? null : null,
    shares: c.db.all<{ name: string; wish: string; amount: number }>('SELECT name, wish, amount FROM shares WHERE pot_id=? ORDER BY at, rowid', p.id)
      .map((x) => ({ name: x.name, wish: x.wish, amount: organiser ? x.amount : null })),
  };
}

export async function chipIn(c: Ctx, token: string, r: { idem: string; name: string; wish: string; amount: number; method: PayMethod; simulateDecline?: boolean }) {
  const check = () => {
    const p = find(c, token);
    if (p.status !== 'open' || p.closes_at <= now(c)) throw new AppError('pot_closed', 409);
    if (total(c, p.id) + r.amount > MAX_GIFT) throw new AppError('pot_full', 422, { left: MAX_GIFT - total(c, p.id) });
    return p;
  };
  const seen = () => !!c.db.get('SELECT 1 x FROM shares WHERE idem=?', r.idem);
  if (seen()) return;
  check();
  const paid = await c.payments.charge({ amount: r.amount, method: r.method, idem: r.idem, simulateDecline: r.simulateDecline });
  if (!paid.ok) throw new AppError('payment_declined', 402);
  try {
    c.db.tx(() => {
      if (seen()) return;
      const p = check();
      c.db.insert('shares', { id: newId('shr'), pot_id: p.id, idem: r.idem, name: r.name, wish: r.wish, amount: r.amount, payment_ref: paid.ref, at: now(c) });
      post(c, 'qattah share', p.id, [['cash', r.amount], ['pots_owed', -r.amount]]);
    });
  } catch (e) {
    // The pot closed or filled while the payment was in flight: give the money straight back.
    await c.payments.refund({ ref: paid.ref, amount: r.amount, idem: `undo_${r.idem}` });
    throw e;
  }
}

export function sendPot(c: Ctx, token: string, message: string, lang: 'ar' | 'en', key: string | undefined, s: Session) {
  return c.db.tx(() => {
    const p = find(c, token);
    if (!isOrganiser(c, p, key, s)) throw new AppError('not_yours', 403);
    const amount = total(c, p.id);
    if (amount < MIN_GIFT) throw new AppError('pot_too_small');
    if (!c.db.run(`UPDATE pots SET status='sent' WHERE id=? AND status='open'`, p.id)) throw new AppError('pot_closed', 409);
    const o = createOrder(c, {
      kind: 'qattah', idem: `pot_${p.id}`, payerName: p.organiser_name, payerPhone: p.organiser_phone, potId: p.id,
      gifts: [{ name: p.for_name, phone: p.for_phone, amount, occasion: p.occasion, message, lang, sendAt: now(c) }],
    });
    post(c, 'qattah sent', p.id, [['pots_owed', amount], ['gifts_owed', -amount]]);
    return o;
  });
}

function close(c: Ctx, p: Pot) {
  c.db.tx(() => {
    if (!c.db.run(`UPDATE pots SET status='cancelled' WHERE id=? AND status='open'`, p.id)) throw new AppError('pot_closed', 409);
    const amount = total(c, p.id);
    refundShares(c, p.id);
    if (amount) post(c, 'qattah cancelled', p.id, [['pots_owed', amount], ['cash', -amount]]);
  });
}
export function cancelPot(c: Ctx, token: string, key: string | undefined, s: Session) {
  const p = find(c, token);
  if (!isOrganiser(c, p, key, s)) throw new AppError('not_yours', 403);
  close(c, p);
}
/** A pot nobody sends is refunded two weeks after it closes. */
export function closeForgottenPots(c: Ctx) {
  for (const p of c.db.all<Pot>(`SELECT * FROM pots WHERE status='open' AND closes_at<=?`, now(c) - POT_GRACE_DAYS * DAY)) {
    close(c, p);
    tellPayer(c, p.organiser_phone, 'returned', `انتهت مدة قطّة «${p.title}» ولم تُرسل، فأعدنا المبالغ لأصحابها.`, `/q/${p.token}`);
  }
}
