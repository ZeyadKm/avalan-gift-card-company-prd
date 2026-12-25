import { createApp, run } from '../server/app.ts';
import type { Ctx } from '../server/ctx.ts';
import { Db } from '../server/db.ts';
import { nodeDriver } from '../server/driver-node.ts';
import { proof } from '../server/ledger.ts';
import { sandboxMessaging, sandboxPayments } from '../server/providers.ts';
import { SCHEMA } from '../server/schema.ts';
import { DEMO_PASSWORD, seed } from '../server/seed.ts';
import { Vault } from '../server/vault.ts';
import { DAY } from '../shared/rules.ts';

export const T0 = Date.parse('2026-12-25T18:00:00Z');
export function world() {
  const charges: { amount: number; idem: string }[] = [], refunds: { ref: string; amount: number }[] = [];
  const c: Ctx = {
    db: new Db(nodeDriver(':memory:')), vault: new Vault('ab'.repeat(32)), messaging: sandboxMessaging, baseUrl: 'https://test', sandbox: true, clockOffset: 0, realNow: () => T0,
    payments: {
      async charge(r) { const x = await sandboxPayments.charge(r); if (x.ok && !charges.some((k) => k.idem === r.idem)) charges.push(r); return x; },
      async find(idem) { return charges.some((k) => k.idem === idem) ? { ref: `sbx_${idem}` } : null; },
      async refund(r) { if (!r.ref.startsWith('sbx_seed')) refunds.push(r); },
    },
  };
  c.db.exec(SCHEMA);
  seed(c);
  const app = createApp(c, { transport: 'header' });
  const call = async (path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await app.request(`/api${path}`, body === undefined ? { headers } : { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });
    return { status: r.status, data: (await r.json()) as any };
  };
  const login = async (email: string) => ({ 'x-session': (await call('/staff/login', { email, password: DEMO_PASSWORD })).data.session as string });
  const inbox = (last4: string) => c.db.all<{ kind: string; channel: string; status: string; body: string; link: string }>('SELECT * FROM outbox WHERE phone LIKE ? ORDER BY id DESC', `%${last4}`)
    .map((m) => ({ ...m, body: c.vault.open(m.body), link: m.link && c.vault.open(m.link) }));
  let n = 0;
  const order = (over: Record<string, unknown> = {}) => ({
    idem: `test-order-${String(++n).padStart(8, '0')}`, payerName: 'نورة', payerPhone: '0551234567', method: 'mada', lang: 'ar', occasion: 'birthday', message: 'كل عام وأنت بخير',
    gifts: [{ name: 'فهد', phone: '0559876543', amount: 300_00 }], ...over,
  });
  /** Buy, open and return everything needed to act as either side. */
  const landed = async (over: Record<string, unknown> = {}, last4 = '6543') => {
    const o = (await call('/orders', order(over))).data as { token: string; manageKey: string };
    const link = inbox(last4).find((m) => m.kind === 'gift')!.link.replace('/g/', '');
    const v = (await call(`/g/${link}/open`, { last4 })).data.viewKey as string;
    const mk = { 'x-manage-key': o.manageKey }, vk = { 'x-view-key': v };
    const id = (await call(`/orders/${o.token}`, undefined, mk)).data.gifts[0].id as string;
    return { o, link, mk, vk, id };
  };
  return {
    c, call, login, inbox, order, landed, charges, refunds, proof: () => proof(c),
    days: async (d: number) => { for (let i = 0; i < d; i++) { c.clockOffset += DAY; await run(c); } },
  };
}
