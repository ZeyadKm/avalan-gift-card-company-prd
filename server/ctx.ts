import { randomBytes } from '@noble/hashes/utils.js';
import type { Db } from './db.ts';
import type { Vault } from './vault.ts';
import type { Messaging, Payments } from './providers.ts';
import { DAY } from '../shared/rules.ts';

export interface Ctx {
  db: Db;
  vault: Vault;
  payments: Payments;
  messaging: Messaging;
  /** Prefix for links in messages, e.g. https://avalan.sa or "#" in the browser demo. */
  baseUrl: string;
  sandbox: boolean;
  /** Milliseconds added to the real clock. Only the sandbox can move it. */
  clockOffset: number;
  realNow: () => number;
}
export const now = (c: Ctx) => c.realNow() + c.clockOffset;

/** The code is translated by the client; the message is for logs. */
export class AppError extends Error {
  constructor(public code: string, public status: 400 | 401 | 402 | 403 | 404 | 409 | 422 | 429 = 422, public detail?: unknown) { super(code); }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const newId = (prefix: string) => `${prefix}_${hex(randomBytes(9))}`;
/** 128 bits: unguessable link or key. */
export const newSecret = () => hex(randomBytes(16));

/** Counts attempts in a window and throws once over the limit. Kept outside business transactions so a failure still counts. */
export function limit(c: Ctx, key: string, max: number, windowMs: number) {
  const t = now(c);
  const row = c.db.get<{ count: number; reset_at: number }>('SELECT count, reset_at FROM limits WHERE key=?', key);
  if (row && row.reset_at > t) {
    if (row.count >= max) throw new AppError('too_many_attempts', 429, { retryAt: row.reset_at });
    c.db.run('UPDATE limits SET count=count+1 WHERE key=?', key);
  } else {
    c.db.run('INSERT INTO limits(key,count,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=1, reset_at=excluded.reset_at', key, t + windowMs);
  }
}
/** Checks a limit without counting, for limits that only count failures. */
export function refuseIfLimited(c: Ctx, key: string, max: number) {
  const row = c.db.get<{ reset_at: number }>('SELECT reset_at FROM limits WHERE key=? AND count>=? AND reset_at>?', key, max, now(c));
  if (row) throw new AppError('too_many_attempts', 429, { retryAt: row.reset_at });
}
export const clearLimit = (c: Ctx, key: string) => c.db.run('DELETE FROM limits WHERE key=?', key);

export const audit = (c: Ctx, actor: string, action: string, ref: string) =>
  c.db.insert('audit', { actor, action, ref, at: now(c) });

export const inMonths = (ms: number, months: number) => { const d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + months); return d.getTime(); };
export { DAY };
