import { type Ctx, newId, now } from './ctx.ts';

/** Fixed accounts, plus org:<id> for company balances and shop:<id> for what a shop is owed. */
export type Account = 'cash' | 'gifts_owed' | 'cards_owed' | 'pots_owed' | 'commission' | 'fees' | 'vat' | `org:${string}` | `shop:${string}`;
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
  const checks = [
    { id: 'zero_sum', ledger: one('SELECT COALESCE(SUM(amount),0) s FROM ledger'), records: 0 },
    { id: 'gifts_owed', ledger: owed(c, 'gifts_owed'), records: one(`SELECT COALESCE(SUM(amount),0) s FROM gifts WHERE status NOT IN ('claimed','returned')`) },
    { id: 'cards_owed', ledger: owed(c, 'cards_owed'), records: one('SELECT COALESCE(SUM(balance),0) s FROM cards') },
    { id: 'pots_owed', ledger: owed(c, 'pots_owed'), records: one(`SELECT COALESCE(SUM(s.amount),0) s FROM shares s JOIN pots p ON p.id=s.pot_id WHERE p.status='open'`) },
  ];
  return { ok: checks.every((k) => k.ledger === k.records), checks };
}
