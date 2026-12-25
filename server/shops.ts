import { VAT_BPS, bps, latinDigits, maskPhone } from '../shared/rules.ts';
import type { Staff } from './auth.ts';
import { AppError, type Ctx, audit, limit, newId, now, refuseIfLimited } from './ctx.ts';
import { owed, post, proof } from './ledger.ts';

interface Card { id: string; merchant_id: string; amount: number; balance: number; expires_at: number }

/** Looks a code up for this shop only. Another shop's code reads the same as a wrong one. */
function lookup(c: Ctx, s: Staff, raw: string) {
  const key = `till:${s.id}`, code = latinDigits(raw).replace(/\D/g, '');
  // Refuse before looking, or a guesser could carry on past the limit and still learn of a hit.
  refuseIfLimited(c, key, 10);
  const k = c.db.get<Card>('SELECT * FROM cards WHERE code_hash=? AND merchant_id=?', c.vault.digest(`code:${code}`), s.merchant_id);
  if (!k) { limit(c, key, 10, 10 * 60_000); throw new AppError('code_not_found', 404); }
  if (k.expires_at <= now(c)) throw new AppError('card_expired', 409);
  return k;
}
export const checkCode = (c: Ctx, s: Staff, code: string) => { const k = lookup(c, s, code); return { amount: k.amount, balance: k.balance, expiresAt: k.expires_at }; };

/** US-22. The idempotency key makes a double tap harmless; the WHERE clause makes an overdraw impossible. */
export function redeem(c: Ctx, s: Staff, r: { code: string; amount: number; idem: string }) {
  const k = lookup(c, s, r.code);
  return c.db.tx(() => {
    const prev = c.db.get<{ card_id: string; amount: number; balance_after: number }>('SELECT * FROM redemptions WHERE merchant_id=? AND idem=?', s.merchant_id, r.idem);
    if (prev) {
      if (prev.card_id !== k.id || prev.amount !== r.amount) throw new AppError('conflict', 409);
      return { taken: prev.amount, balance: prev.balance_after };
    }
    if (!c.db.run('UPDATE cards SET balance=balance-? WHERE id=? AND balance>=?', r.amount, k.id, r.amount)) throw new AppError('not_enough_balance', 409, { balance: k.balance });
    const rate = c.db.get<{ commission_bps: number }>('SELECT commission_bps FROM merchants WHERE id=?', s.merchant_id)!.commission_bps;
    const commission = bps(r.amount, rate), vat = bps(commission, VAT_BPS), balance = k.balance - r.amount;
    c.db.insert('redemptions', { id: newId('rdm'), card_id: k.id, merchant_id: s.merchant_id, idem: r.idem, amount: r.amount, commission, vat, balance_after: balance, staff_id: s.id, at: now(c) });
    post(c, 'card spent', k.id, [['cards_owed', r.amount], [`shop:${s.merchant_id!}`, -(r.amount - commission - vat)], ['commission', -commission], ['vat', -vat]]);
    return { taken: r.amount, balance };
  });
}

export function shopSummary(c: Ctx, s: Staff) {
  const t = c.db.get<{ amount: number; commission: number; vat: number }>('SELECT COALESCE(SUM(amount),0) amount, COALESCE(SUM(commission),0) commission, COALESCE(SUM(vat),0) vat FROM redemptions WHERE merchant_id=?', s.merchant_id)!;
  const payable = owed(c, `shop:${s.merchant_id!}`);
  return {
    shop: s.merchant_id, spent: t.amount, commission: t.commission, vat: t.vat, payable, settled: t.amount - t.commission - t.vat - payable,
    recent: c.db.all<{ amount: number; at: number }>('SELECT amount, at FROM redemptions WHERE merchant_id=? ORDER BY at DESC, rowid DESC LIMIT 12', s.merchant_id),
  };
}

/* ---------- Operations ---------- */

export function opsView(c: Ctx) {
  const n = (sql: string) => c.db.get<{ n: number }>(sql)!.n;
  return {
    proof: proof(c), cash: 0 - owed(c, 'cash'), commission: owed(c, 'commission'), fees: owed(c, 'fees'), vat: owed(c, 'vat'),
    byStatus: Object.fromEntries(c.db.all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM gifts GROUP BY status').map((x) => [x.status, x.n])),
    refundsQueued: n(`SELECT COUNT(*) n FROM refunds WHERE status='queued'`),
    stuck: c.db.all<{ id: string; name: string; phone: string; amount: number; send_at: number; kind: string }>(
      `SELECT g.id, g.name, g.phone, g.amount, g.send_at, o.kind FROM gifts g JOIN orders o ON o.id=g.order_id WHERE g.status='failed' ORDER BY g.send_at LIMIT 100`)
      .map((g) => ({ id: g.id, name: g.name, phone: maskPhone(g.phone), amount: g.amount, sendAt: g.send_at, kind: g.kind })),
    shops: c.db.all<{ id: string }>('SELECT id FROM merchants ORDER BY rowid').map((m) => ({ id: m.id, payable: owed(c, `shop:${m.id}`) })).filter((m) => m.payable > 0),
    audit: c.db.all<{ actor: string; action: string; ref: string; at: number }>('SELECT a.actor, a.action, a.ref, a.at FROM audit a ORDER BY a.id DESC LIMIT 30')
      .map((a) => ({ ...a, actor: c.db.get<{ email: string }>('SELECT email FROM staff WHERE id=?', a.actor)?.email ?? a.actor })),
  };
}
export function settle(c: Ctx, s: Staff, merchantId: string) {
  c.db.tx(() => {
    const amount = owed(c, `shop:${merchantId}`);
    if (amount <= 0) throw new AppError('nothing_to_settle', 409);
    c.db.insert('transfers', { id: newId('trf'), kind: 'settlement', party: merchantId, amount, at: now(c) });
    post(c, 'shop settled', merchantId, [[`shop:${merchantId}`, amount], ['cash', -amount]]);
    audit(c, s.id, 'shop.settle', `${merchantId}:${amount}`);
  });
}
