import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { createApp, run } from './app.ts';
import type { Ctx } from './ctx.ts';
import { Db } from './db.ts';
import { nodeDriver } from './driver-node.ts';
import { sandboxMessaging, sandboxPayments } from './providers.ts';
import { SCHEMA } from './schema.ts';
import { seed } from './seed.ts';
import { Vault } from './vault.ts';

const port = Number(process.env.PORT ?? 8787), dir = process.env.AVALAN_DATA ?? 'data';
if (process.env.AVALAN_MODE === 'live') {
  console.error('Live mode needs a real payment provider and a messaging provider. Implement Payments and Messaging in server/providers.ts first.');
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
let key = process.env.AVALAN_KEY;
if (!key) {
  const f = `${dir}/sandbox.key`;
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  key = readFileSync(f, 'utf8').trim();
}
const ctx: Ctx = {
  db: new Db(nodeDriver(`${dir}/avalan.db`)), vault: new Vault(key), payments: sandboxPayments, messaging: sandboxMessaging,
  baseUrl: process.env.AVALAN_URL ?? `http://localhost:${port}`, sandbox: true, clockOffset: 0, realNow: Date.now,
};
ctx.db.exec(SCHEMA);
seed(ctx);

const app = new Hono();
app.use('*', secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], fontSrc: ["'self'", 'data:'], objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"] },
  referrerPolicy: 'no-referrer', // Private links must not leak to other sites.
}));
app.route('/', createApp(ctx, { transport: 'cookie', secure: ctx.baseUrl.startsWith('https'), from: (x) => getConnInfo(x).remote.address ?? 'unknown' }));
app.use('*', serveStatic({ root: './dist' }));
app.get('*', serveStatic({ root: './dist', path: 'index.html' }));

setInterval(() => run(ctx).catch((e) => console.error('worker', e)), 5000);
serve({ fetch: app.fetch, port }, () => console.log(`Avalan sandbox on http://localhost:${port}`));
