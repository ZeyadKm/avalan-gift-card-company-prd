import { type Ctx, newId, now } from './ctx.ts';

/** Fixed accounts, plus org:<id> for company balances and shop:<id> for what a shop is owed. */
export type Account = 'cash' | 'gifts_owed' | 'cards_owed' | 'pots_owed' | 'refunds_owed' | 'commission' | 'fees' | 'vat' | `org:${string}` | `shop:${string}`;
/** Debits are positive, credits negative. */
export type Line = [Account, number];

export function post(c: Ctx, memo: string, ref: string, lines: Line[]) {
  if (lines.some(([, a]) => !Number.isSafeInteger(a))) throw new Error('ledger: amounts must be integers');
  if (lines.reduce((s, [, a]) => s + a, 0) !== 0) throw new Error('ledger: entry does not balance');
  const txn = newId('tx'), at = now(c);
  c.db.tx(() => { for (const [account, amount] of lines) if (amount !== 0) c.db.insert('ledger', { txn, account, amount, memo, ref, at }); });
}
const sum = (c: Ctx, account: string) => c.db.get<{ s: number }>('SELECT COALESCE(SUM(amount),0) s FROM ledger WHERE account=?', account)!.s;
/** What we owe on a liability account, as a positive number. */
export const owed = (c: Ctx, account: Account) => 0 - sum(c, account);

/** Compares the ledger with the live records it stands for. */
export function proof(c: Ctx) {
  const one = (sql: string) => c.db.get<{ s: number }>(sql)!.s;
  const like = (prefix: string) => 0 - c.db.get<{ s: number }>('SELECT COALESCE(SUM(amount),0) s FROM ledger WHERE account LIKE ?', `${prefix}%`)!.s;
  const checks = [
    { id: 'zero_sum', ledger: one('SELECT COALESCE(SUM(amount),0) s FROM ledger'), records: 0 },
    { id: 'gifts_owed', ledger: owed(c, 'gifts_owed'), records: one(`SELECT COALESCE(SUM(amount),0) s FROM gifts WHERE status NOT IN ('claimed','returned')`) },
    { id: 'cards_owed', ledger: owed(c, 'cards_owed'), records: one('SELECT COALESCE(SUM(balance),0) s FROM cards') },
    { id: 'pots_owed', ledger: owed(c, 'pots_owed'), records: one(`SELECT COALESCE(SUM(s.amount),0) s FROM shares s JOIN pots p ON p.id=s.pot_id WHERE p.status='open'`) },
    { id: 'refunds_owed', ledger: owed(c, 'refunds_owed'), records: one(`SELECT COALESCE(SUM(amount),0) s FROM refunds WHERE status='queued'`) },
    // Cash is checked against what the provider was asked for, not against our own promises.
    { id: 'cash', ledger: 0 - owed(c, 'cash'), records: one(`SELECT (SELECT COALESCE(SUM(amount),0) FROM intents WHERE state IN ('used','undone')) - (SELECT COALESCE(SUM(amount),0) FROM refunds WHERE status='done')
      + (SELECT COALESCE(SUM(CASE kind WHEN 'topup' THEN amount ELSE -amount END),0) FROM transfers) s`) },
    { id: 'companies', ledger: like('org:'), records: one(`SELECT (SELECT COALESCE(SUM(amount),0) FROM transfers WHERE kind='topup') - (SELECT COALESCE(SUM(face+fee+vat),0) FROM batches WHERE status='approved')
      + (SELECT COALESCE(SUM(g.amount),0) FROM gifts g JOIN orders o ON o.id=g.order_id WHERE o.kind='business' AND g.status='returned') s`) },
    { id: 'shops', ledger: like('shop:'), records: one(`SELECT (SELECT COALESCE(SUM(amount-commission-vat),0) FROM redemptions) - (SELECT COALESCE(SUM(amount),0) FROM transfers WHERE kind='settlement') s`) },
    { id: 'income', ledger: owed(c, 'commission') + owed(c, 'fees'), records: one(`SELECT (SELECT COALESCE(SUM(commission),0) FROM redemptions) + (SELECT COALESCE(SUM(fee),0) FROM batches WHERE status='approved') s`) },
    { id: 'vat', ledger: owed(c, 'vat'), records: one(`SELECT (SELECT COALESCE(SUM(vat),0) FROM redemptions) + (SELECT COALESCE(SUM(vat),0) FROM batches WHERE status='approved') s`) },
  ];
  return { ok: checks.every((k) => k.ledger === k.records), checks };
}
