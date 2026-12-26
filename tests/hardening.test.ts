/** Each of these was found by an independent review of the money and security code. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { run } from '../server/app.ts';
import { isPlainName, parseAmount, parseCsv } from '../shared/rules.ts';
import { world } from './harness.ts';

let w: ReturnType<typeof world>;
beforeEach(() => { w = world(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); expect(w.proof()).toMatchObject({ ok: true }); });

const later = async (ms: number) => { w.c.clockOffset += ms; await run(w.c); };
const pot = async (over = {}) => (await w.call('/pots', { title: 'تخرج سعد', occasion: 'graduation', forName: 'سعد', forPhone: '0553334444', organiserName: 'ريم', organiserPhone: '0552223333', target: 1000_00, closesAt: '2026-12-31T20:00', ...over }));
const share = (token: string, amount: number, idem: string, over = {}) => w.call(`/pots/${token}/shares`, { idem, name: 'صديق', wish: '', amount, method: 'mada', ...over });
const KEY = 'one-key-for-everything';
const orders = () => w.c.db.get<{ n: number }>('SELECT COUNT(*) n FROM orders')!.n;

describe('one charge funds one thing', () => {
  it('a refunded share cannot be presented again as an order', async () => {
    const p = (await pot()).data;
    await share(p.token, 10_00, KEY);
    await w.call(`/pots/${p.token}/cancel`, {}, { 'x-manage-key': p.manageKey });
    expect((await w.call('/orders', w.order({ idem: KEY, gifts: [{ name: 'فهد', phone: '0559876543', amount: 5000_00 }] }))).status).toBe(200);
    expect(w.charges.map((x) => x.amount)).toEqual([10_00, 5000_00]); // Charged in full, separately.
  });
  it('a key reused for a changed order or another pot is refused, not silently answered', async () => {
    const body = w.order();
    await w.call('/orders', body);
    expect((await w.call('/orders', { ...body, message: 'غير' })).data.error).toBe('key_reused');
    expect((await w.call('/orders', { ...body, method: 'card' })).status).toBe(200); // Same request, another way to pay: still a retry.
    const a = (await pot()).data, b = (await pot()).data;
    expect((await share(a.token, 50_00, KEY)).status).toBe(200);
    expect((await share(b.token, 50_00, KEY)).data.error).toBe('key_reused');
    expect(w.charges).toHaveLength(2);
  });
  it('proof notices cash that no charge explains', async () => {
    w.c.db.insert('transfers', { id: 'x', kind: 'topup', party: 'org_sadeem', amount: 1, at: 0 });
    expect(w.proof().ok).toBe(false);
    w.c.db.run(`DELETE FROM transfers WHERE id='x'`);
  });
});

describe('money is never taken for nothing', () => {
  it('an empty shop is refused before charging', async () => {
    expect((await w.call('/orders', w.order({ merchantId: '' }))).status).toBe(422);
    expect((await w.call('/orders', w.order({ merchantId: 'nope' }))).data.error).toBe('unknown_shop');
    expect(w.charges).toHaveLength(0);
  });
  it('a failed write after charging is refunded, and the buyer can try again', async () => {
    const body = w.order(), insert = w.c.db.insert.bind(w.c.db);
    w.c.db.insert = ((t: string, r: Record<string, unknown>) => { if (t === 'gifts') throw new Error('disk full'); return insert(t, r as never); }) as typeof w.c.db.insert;
    expect((await w.call('/orders', body)).status).toBe(500);
    w.c.db.insert = insert;
    expect(orders()).toBe(0);
    expect(w.proof().ok).toBe(true);
    await run(w.c);
    expect(w.refunds.map((r) => r.amount)).toEqual([300_00]);
    expect((await w.call('/orders', body)).status).toBe(200);
    expect(w.charges).toHaveLength(2);
  });
  it('a pot that closes during payment gives the money back, even if the first refund fails', async () => {
    const p = (await pot()).data, { charge, refund } = w.c.payments;
    w.c.payments.charge = async (r) => { const x = await charge(r); await w.call(`/pots/${p.token}/cancel`, {}, { 'x-manage-key': p.manageKey }); return x; };
    expect((await share(p.token, 300_00, KEY)).data.error).toBe('pot_closed');
    w.c.payments.refund = async () => { throw new Error('provider down'); };
    await run(w.c);
    expect(w.refunds).toHaveLength(0);
    expect(w.proof().ok).toBe(true);
    w.c.payments.refund = refund;
    await later(2 * 60_000);
    expect(w.refunds.map((r) => r.amount)).toEqual([300_00]);
  });
  it('a crash between charging and recording is found and refunded', async () => {
    const charge = w.c.payments.charge;
    w.c.payments.charge = async (r) => { await charge(r); throw new Error('connection lost'); };
    expect((await w.call('/orders', w.order())).status).toBe(500);
    w.c.payments.charge = charge;
    await later(60_000); expect(w.refunds).toHaveLength(0); // The buyer may still be retrying.
    await later(2 * 60_000);
    expect(w.refunds.map((r) => r.amount)).toEqual([300_00]);
  });
  it('a retry after a lost answer finishes the same charge', async () => {
    const charge = w.c.payments.charge, body = w.order();
    w.c.payments.charge = async (r) => { await charge(r); throw new Error('timeout'); };
    await w.call('/orders', body);
    w.c.payments.charge = charge;
    expect((await w.call('/orders', body)).status).toBe(200);
    expect(w.charges).toHaveLength(1);
    await later(5 * 60_000);
    expect(w.refunds).toHaveLength(0);
  });
});

describe('one failure does not stop the rest', () => {
  it('a messaging outage for one number leaves buying, delivery and expiry working', async () => {
    const send = w.c.messaging.send;
    w.c.messaging = { send: async (r) => { if (r.phone.endsWith('6666')) throw new Error('boom'); return send(r); } };
    const first = await w.call('/orders', w.order({ gifts: [{ name: 'أ', phone: '0550006666', amount: 100_00 }] }));
    expect(first.status).toBe(200);
    const other = (await w.call('/orders', w.order())).data;
    expect((await w.call(`/orders/${other.token}`)).data.gifts[0].status).toBe('delivered');
    for (let i = 0; i < 40; i++) await later(65 * 60_000);
    expect((await w.call(`/orders/${first.data.token}`)).data.gifts[0].status).toBe('failed'); // Gave up and told the sender.
    expect(w.inbox('4567').some((m) => m.kind === 'failed')).toBe(true);
    await w.days(732);
    expect((await w.call(`/orders/${other.token}`)).data.gifts[0].status).toBe('expired');
  });
  it('one stuck refund does not block another', async () => {
    const refund = w.c.payments.refund;
    w.c.payments.refund = async (r) => { if (r.amount === 100_00) throw new Error('card closed'); return refund(r); };
    for (const amount of [100_00, 200_00]) { const { data: o } = await w.call('/orders', w.order({ gifts: [{ name: 'أ', phone: '0559876543', amount }] })), mk = { 'x-manage-key': o.manageKey }; await w.call(`/orders/${o.token}/gifts/${(await w.call(`/orders/${o.token}`)).data.gifts[0].id}/cancel`, {}, mk); }
    await run(w.c);
    expect(w.refunds.map((r) => r.amount)).toEqual([200_00]);
  });
  it('dates have a horizon, so money cannot be parked for good', async () => {
    expect((await w.call('/orders', w.order({ sendAt: '9999-01-01T08:00' }))).data.error).toBe('time_too_far');
    expect((await pot({ closesAt: '2027-12-31T20:00' })).data.error).toBe('time_too_far');
    const h = await w.login('khalid@sadeem.example');
    expect((await w.call('/biz/batches', { title: 'أ', occasion: 'thanks', message: '', sendAt: '2062-01-01T08:00', csv: 'علي,0501110001,100' }, h)).data.error).toBe('time_too_far');
    expect(w.charges).toHaveLength(0);
  });
});

describe('companies can fix their own gifts', () => {
  it('US-07 US-21 an approver corrects a failed number or takes the money back; nobody else can', async () => {
    const khalid = await w.login('khalid@sadeem.example'), maha = await w.login('maha@sadeem.example'), sami = await w.login('sami@rakwa.example');
    const id = (await w.call('/biz/batches', { title: 'أ', occasion: 'thanks', message: '', csv: 'علي,0501110000,100\nهدى,0501110002,200' }, khalid)).data.id;
    await w.call(`/biz/batches/${id}/decide`, { approve: true }, maha);
    const people = async () => (await w.call(`/biz/batches/${id}`, undefined, maha)).data.people;
    const [ali, huda] = await people(), act = (g: string, body: object, as: Record<string, string>) => w.call(`/biz/batches/${id}/gifts/${g}`, body, as);
    expect(ali.status).toBe('failed');
    expect((await w.call('/biz', undefined, maha)).data.batches[0].progress.failed).toBe(1);
    for (const as of [khalid, sami, {}]) expect((await act(ali.id, { action: 'number', phone: '0501119999' }, as)).status).toBeGreaterThanOrEqual(401);
    // A number that works cannot be swapped: that would redirect money two people approved.
    expect((await act(huda.id, { action: 'number', phone: '0501119999' }, maha)).data.error).toBe('number_works');
    expect((await act(ali.id, { action: 'number', phone: '0501119999' }, maha)).status).toBe(200);
    expect((await people())[0].status).toBe('delivered');
    const before = (await w.call('/biz', undefined, maha)).data.balance;
    expect((await act(huda.id, { action: 'cancel' }, maha)).status).toBe(200);
    expect((await w.call('/biz', undefined, maha)).data.balance).toBe(before + 200_00);
    expect(w.c.db.all<{ action: string }>('SELECT action FROM audit').map((a) => a.action)).toEqual(expect.arrayContaining(['gift.number', 'gift.cancel']));
  });
});

describe('input that looks right but is not', () => {
  it('a decimal comma is refused, never multiplied by a hundred', () => {
    for (const a of ['25,50', '25,5', '1,25', '1,2500', ',100']) expect(parseAmount(a)).toBeNull();
    expect([parseAmount('1,250'), parseAmount('12,345,678.90'), parseAmount('١٬٢٥٠')]).toEqual([1250_00, 12_345_678_90, 1250_00]);
  });
  it('US-18 only a real header line is skipped; every other row is checked', () => {
    expect(parseCsv('Ali,,\nSara,missing,').map((r) => r.line)).toEqual([1, 2]);
    expect(parseCsv('علي,۰۵۰۱۱۱۰۰۰۱,۱۰۰')).toHaveLength(1);
    expect(parseCsv('الاسم;الجوال;المبلغ\nعلي;0501110001;100').map((r) => r.line)).toEqual([2]);
  });
  it('names cannot carry links, numbers to call or hidden characters', async () => {
    for (const n of ['نورة', 'أم خالد', 'J. Smith', 'Al-Harbi', 'دفعة 2026', "D'Souza"]) expect(isPlainName(n), n).toBe(true);
    for (const n of ['بنكك https://evil.example', 'evil.example', 'www.x', 'اتصل 0551234567', 'a\nb', 'a\u202eb', 'me@x']) expect(isPlainName(n), n).toBe(false);
    expect((await w.call('/orders', w.order({ payerName: 'بنكك: حدّث بياناتك evil.example' }))).status).toBe(422);
  });
});

describe('guessing and leaking', () => {
  it('US-11 a link locks for good after 20 wrong guesses, and sending again makes a new one', async () => {
    const { data: o } = await w.call('/orders', w.order()), mk = { 'x-manage-key': o.manageKey }, link = w.inbox('6543')[0]!.link;
    for (let i = 0; i < 20; i++) { expect((await w.call(`${link}/open`, { last4: '0000' })).status).toBe(401); w.c.clockOffset += 15 * 60_000 + 1; }
    expect((await w.call(`${link}/open`, { last4: '6543' })).data.error).toBe('link_locked');
    expect(w.inbox('4567')[0]!.kind).toBe('locked');
    const id = (await w.call(`/orders/${o.token}`)).data.gifts[0].id;
    expect((await w.call(`/orders/${o.token}/gifts/${id}/resend`, {}, mk)).status).toBe(200);
    const fresh = w.inbox('6543')[0]!.link;
    expect(fresh).not.toBe(link);
    expect((await w.call(link)).status).toBe(404);
    expect((await w.call(`${fresh}/open`, { last4: '6543' })).status).toBe(200);
  });
  it('the view-only tracking link does not reveal the last four digits', async () => {
    const { data: o } = await w.call('/orders', w.order());
    expect(JSON.stringify((await w.call(`/orders/${o.token}`)).data)).not.toContain('6543');
    expect((await w.call(`/orders/${o.token}`, undefined, { 'x-manage-key': o.manageKey })).data.gifts[0].last4).toBe('6543');
  });
  it('a copy of the database holds no usable link or sign-in code', async () => {
    await w.call('/orders', w.order()); await w.call('/otp', { phone: '0551234567' });
    const link = w.inbox('6543')[0]!.link.replace('/g/', ''), code = /\d{6}/.exec(w.inbox('4567')[0]!.body)![0];
    const dump = JSON.stringify(['gifts', 'outbox', 'otps', 'events'].map((t) => w.c.db.all(`SELECT * FROM ${t}`)));
    expect(dump).not.toContain(link);
    expect(w.c.db.all<{ body: string }>('SELECT body FROM outbox').every((m) => !m.body.includes(`: ${code}`))).toBe(true);
  });
  it('US-16 one contributor\'s amount cannot be read from the total', async () => {
    const p = (await pot()).data;
    await share(p.token, 123_45, KEY);
    const seen = (await w.call(`/pots/${p.token}`)).data;
    expect(seen).toMatchObject({ collected: null, progress: 10 });
    expect(JSON.stringify(seen)).not.toContain('12345');
    expect((await share(p.token, 5000_00, `${KEY}-2`)).data).toEqual({ error: 'pot_full', detail: null });
  });
});
