import type { PayMethod } from '../shared/rules.ts';
import { AppError, type Ctx, newId, now } from './ctx.ts';
import { post } from './ledger.ts';

/**
 * Every charge has a row written before the provider is asked. A charge can fund exactly one thing, and a charge
 * that funds nothing is refunded, whether the cause was a closed pot, a failed write or a crash.
 */
interface Intent { id: string; purpose: 'order' | 'share'; idem: string; print: string; amount: number; state: 'started' | 'charged' | 'used' | 'declined' | 'undone'; ref: string | null; at: number }
const STALE = 2 * 60_000;

const find = (c: Ctx, purpose: Intent['purpose'], idem: string) => c.db.get<Intent>('SELECT * FROM intents WHERE purpose=? AND idem=?', purpose, idem);
/** Has this key already bought something? Throws if the key is reused for a different request. */
export function alreadyUsed(c: Ctx, purpose: Intent['purpose'], idem: string, print: string) {
  const i = find(c, purpose, idem);
  if (i && i.print !== print) throw new AppError('key_reused', 409);
  return i?.state === 'used';
}
/** Frees the key, so the buyer can try again with a new charge. */
const retire = (c: Ctx, id: string, to: 'declined' | 'undone', from: string) =>
  c.db.run(`UPDATE intents SET state=?, idem=idem||':'||id WHERE id=? AND state=?`, to, id, from) === 1;

/**
 * Charges, then runs `record` in one transaction with marking the charge as used.
 * The provider is given our own id, never the client's key, so one charge cannot be presented twice.
 */
export async function payFor<T>(c: Ctx, r: { purpose: Intent['purpose']; idem: string; print: string; amount: number; method: PayMethod; simulateDecline?: boolean }, record: (ref: string) => T, replay: () => T): Promise<T> {
  if (!find(c, r.purpose, r.idem)) c.db.insert('intents', { id: newId('pay'), purpose: r.purpose, idem: r.idem, print: r.print, amount: r.amount, state: 'started', at: now(c) });
  if (alreadyUsed(c, r.purpose, r.idem, r.print)) return replay();
  const i = find(c, r.purpose, r.idem)!;
  const paid = await c.payments.charge({ amount: r.amount, method: r.method, idem: i.id, simulateDecline: r.simulateDecline });
  if (!paid.ok) { retire(c, i.id, 'declined', 'started'); throw new AppError('payment_declined', 402); }
  // It may have been given up as stale while the provider was thinking. The money is real, so it counts again.
  c.db.run(`UPDATE intents SET state='charged', ref=? WHERE id=? AND state IN ('started','declined')`, paid.ref, i.id);
  try {
    return c.db.tx(() => {
      if (!c.db.run(`UPDATE intents SET state='used' WHERE id=? AND state='charged'`, i.id)) {
        if (alreadyUsed(c, r.purpose, r.idem, r.print)) return replay();
        throw new AppError('payment_undone', 409);
      }
      return record(paid.ref);
    });
  } catch (e) { undo(c, { ...i, ref: paid.ref }); throw e; }
}
/** Books the charge and owes it straight back. Safe to call twice. */
function undo(c: Ctx, i: Intent) {
  c.db.tx(() => {
    if (!retire(c, i.id, 'undone', 'charged')) return;
    post(c, 'charge undone', i.id, [['cash', i.amount], ['refunds_owed', -i.amount]]);
    refund(c, i.ref!, i.amount);
  });
}
/** Queues a refund. The caller moves the money to refunds_owed; it leaves cash only once the provider confirms. */
export function refund(c: Ctx, paymentRef: string, amount: number) {
  c.db.insert('refunds', { id: newId('rfd'), payment_ref: paymentRef, amount, at: now(c), next_at: now(c) });
}

/** Finds charges left behind by a crash and gives them back. */
export async function sweep(c: Ctx) {
  for (const i of c.db.all<Intent>(`SELECT * FROM intents WHERE state IN ('started','charged') AND at<=?`, now(c) - STALE)) {
    await quietly(`payment ${i.id}`, async () => {
      const ref = i.ref ?? (await c.payments.find(i.id))?.ref;
      if (!ref) { retire(c, i.id, 'declined', 'started'); return; }
      c.db.run(`UPDATE intents SET state='charged', ref=? WHERE id=? AND state='started'`, ref, i.id);
      undo(c, { ...i, ref });
    });
  }
}
export async function payRefunds(c: Ctx) {
  for (const r of c.db.all<{ id: string; payment_ref: string; amount: number; attempts: number }>(`SELECT * FROM refunds WHERE status='queued' AND next_at<=?`, now(c))) {
    const ok = await quietly(`refund ${r.id}`, () => c.payments.refund({ ref: r.payment_ref, amount: r.amount, idem: r.id }));
    if (!ok) { c.db.run('UPDATE refunds SET attempts=attempts+1, next_at=? WHERE id=?', now(c) + backoff(r.attempts), r.id); continue; }
    c.db.tx(() => {
      if (c.db.run(`UPDATE refunds SET status='done' WHERE id=? AND status='queued'`, r.id)) post(c, 'refund paid', r.id, [['refunds_owed', r.amount], ['cash', -r.amount]]);
    });
  }
}

/** 1, 2, 4 … 64 minutes. */
export const backoff = (attempts: number) => 60_000 * 2 ** Math.min(attempts, 6);
/** One failing item must never hold up the rest. */
export async function quietly(what: string, fn: () => unknown) {
  try { await fn(); return true; } catch (e) { console.error(`avalan: ${what} failed`, e); return false; }
}
