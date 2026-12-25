/** Runs the real API and a real SQLite inside the tab, so a demo page needs no server. Everything resets on reload. */
import initSql from 'sql.js/dist/sql-asm.js';
import { createApp, run } from '../server/app.ts';
import type { Ctx } from '../server/ctx.ts';
import { Db } from '../server/db.ts';
import { browserDriver } from '../server/driver-browser.ts';
import { sandboxMessaging, sandboxPayments } from '../server/providers.ts';
import { SCHEMA } from '../server/schema.ts';
import { seed } from '../server/seed.ts';
import { Vault } from '../server/vault.ts';

export async function startDemo() {
  const SQL = await initSql();
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  const ctx: Ctx = { db: new Db(browserDriver(new SQL.Database())), vault: new Vault(key), payments: sandboxPayments, messaging: sandboxMessaging, baseUrl: 'avalan.example', sandbox: true, clockOffset: 0, realNow: Date.now };
  ctx.db.exec(SCHEMA);
  seed(ctx);
  setInterval(() => void run(ctx), 5000);
  const app = createApp(ctx, { transport: 'header' });
  return (path: string, init: RequestInit) => app.request(path, init);
}
