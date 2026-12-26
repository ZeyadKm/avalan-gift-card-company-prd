import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { type Context, Hono } from 'hono';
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
/** How many proxies of ours stand in front. Counted from the right, because anything further left can be forged by the caller. */
const hops = Number(process.env.AVALAN_PROXY_HOPS ?? 0);
const from = (x: Context) => (hops > 0 && x.req.header('x-forwarded-for')?.split(',').at(-hops)?.trim()) || (getConnInfo(x).remote.address ?? 'unknown');
app.get('/healthz', (x) => { ctx.db.get('SELECT 1'); return x.text('ok', 200, { 'cache-control': 'no-store' }); });
app.route('/', createApp(ctx, { transport: 'cookie', secure: ctx.baseUrl.startsWith('https'), from }));

/** A chat shows a preview of any link sent in it. A gift link must look like a gift, and must not say whose or how much. */
const page = (x: Context) => {
  if (!existsSync('dist/index.html')) return x.text('Run npm run build first.', 503);
  let html = readFileSync('dist/index.html', 'utf8').replaceAll('__SITE__', ctx.baseUrl);
  if (x.req.path.startsWith('/g/')) html = html.replace(/(og:title" content=")[^"]*/, '$1وصلتك هدية').replace(/(og:description" content=")[^"]*/, '$1افتحها بآخر 4 أرقام من جوالك.');
  return x.html(html, 200, { 'cache-control': 'no-cache' });
};
app.get('/', page);
app.use('*', serveStatic({ root: './dist', precompressed: true, onFound: (path, x) => { x.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'); } }));
app.get('/assets/*', (x) => x.text('Not found', 404, { 'cache-control': 'no-store' }));
app.get('*', page);

const worker = setInterval(() => run(ctx).catch((e) => console.error('worker', e)), 5000);
const server = serve({ fetch: app.fetch, port }, () => console.log(`Avalan sandbox on http://localhost:${port}`));
/** Finish what is in hand before a new version takes over. */
for (const s of ['SIGTERM', 'SIGINT'] as const) process.once(s, () => { clearInterval(worker); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 8000).unref(); });
