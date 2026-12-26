/** Runs the real API and a real SQLite inside the browser, so a static page needs no server.
 *  The database is kept in this browser's own storage, so a reload or a second tab carries on. Nothing leaves the device. */
import type { SqlJsStatic } from 'sql.js';
import { createApp, run } from '../server/app.ts';
import type { Ctx } from '../server/ctx.ts';
import { Db } from '../server/db.ts';
import { browserDriver } from '../server/driver-browser.ts';
import { sandboxMessaging, sandboxPayments } from '../server/providers.ts';
import { SCHEMA } from '../server/schema.ts';
import { seed } from '../server/seed.ts';
import { Vault } from '../server/vault.ts';

/** The single file carries SQLite as plain script. The static site fetches the smaller WebAssembly build. */
async function sqlite(): Promise<SqlJsStatic> {
  if (import.meta.env.MODE === 'demo') return (await import('sql.js/dist/sql-asm.js')).default();
  const [{ default: init }, { default: wasm }] = await Promise.all([import('sql.js/dist/sql-wasm-browser.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]);
  return init({ locateFile: () => wasm });
}

const SLOT = 'avalan:sandbox';
/** A database saved by an older version of the schema is not opened. */
const version = Array.from(SCHEMA).reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0, 2166136261).toString(36);
interface Saved { version: string; key: string; clock: number; db: string }
const read = (): Saved | null => { try { const s = JSON.parse(localStorage.getItem(SLOT) ?? 'null') as Saved | null; return s?.version === version ? s : null; } catch { return null; } };
const pack = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unpack = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const forget = () => { try { localStorage.removeItem(SLOT); } catch { /* nothing was kept */ } };

export async function startDemo() {
  const SQL = await sqlite();
  let raw = new SQL.Database(), key = '', saved: string | null = null;
  const fresh = () => {
    raw = new SQL.Database(); key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
    Object.assign(ctx, { db: new Db(browserDriver(raw)), vault: new Vault(key), clockOffset: 0 });
    ctx.db.exec(SCHEMA); seed(ctx);
  };
  const open = (s: Saved) => { raw = new SQL.Database(unpack(s.db)); key = s.key; Object.assign(ctx, { db: new Db(browserDriver(raw)), vault: new Vault(key), clockOffset: s.clock }); };
  const save = () => {
    const db = pack(raw.export());
    raw.exec('PRAGMA foreign_keys=ON'); // export() reopens the database and forgets this.
    if (db === saved) return;
    try { localStorage.setItem(SLOT, JSON.stringify({ version, key, clock: ctx.clockOffset, db } satisfies Saved)); saved = db; } catch { /* storage is full or blocked: this tab still works */ }
  };
  const ctx = { payments: sandboxPayments, messaging: sandboxMessaging, baseUrl: 'avalan.example', sandbox: true, clockOffset: 0, realNow: Date.now } as Ctx;
  const last = read();
  try { if (last) open(last); else fresh(); ctx.db.get('SELECT 1 FROM ledger LIMIT 1'); } catch { fresh(); }

  // One change at a time, and never on a copy that another tab has moved past.
  let stale = false, queue: Promise<unknown> = Promise.resolve();
  addEventListener('storage', (e) => { if (e.key === SLOT) stale = true; });
  const turn = <T>(work: () => Promise<T>, changes: boolean): Promise<T> => {
    const next = queue.then(async () => {
      if (stale) { stale = false; const s = read(); if (!s) { location.reload(); return new Promise<never>(() => {}); } open(s); }
      const out = await work();
      if (changes) save();
      return out;
    });
    queue = next.catch(() => {});
    return next;
  };
  setInterval(() => { if (!document.hidden) void turn(() => run(ctx), true); }, 5000);
  const app = createApp(ctx, { transport: 'header' });
  return (path: string, init: RequestInit) => turn(async () => app.request(path, init), init.method !== 'GET');
}
