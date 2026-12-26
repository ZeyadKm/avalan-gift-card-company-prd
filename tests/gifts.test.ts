import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { post } from '../server/ledger.ts';
import { world } from './harness.ts';

let w: ReturnType<typeof world>;
beforeEach(() => { w = world(); });
afterEach(() => { expect(w.proof()).toMatchObject({ ok: true }); }); // US-24 holds after every scenario.

describe('ledger', () => {
  it('US-24 rejects an entry that does not balance, and cannot be rewritten', () => {
    expect(() => post(w.c, 'x', 'x', [['cash', 100], ['gifts_owed', -99]])).toThrow(/balance/);
    expect(() => w.c.db.run('UPDATE ledger SET amount=0')).toThrow(/append-only/);
    expect(() => w.c.db.run('DELETE FROM ledger')).toThrow(/append-only/);
  });
});

describe('sending', () => {
  it('US-01 US-06 a paid gift is delivered and tracked', async () => {
    const { data: o } = await w.call('/orders', w.order());
    const t = await w.call(`/orders/${o.token}`, undefined, { 'x-manage-key': o.manageKey });
    expect(t.data.gifts[0]).toMatchObject({ status: 'delivered', amount: 300_00 });
    expect(t.data.gifts[0].events.map((e: any) => e.type)).toEqual(['paid', 'sent', 'delivered']);
    expect(w.charges).toHaveLength(1);
    expect(w.charges[0]!.amount).toBe(300_00);
  });
  it('US-01 refuses amounts and phones outside the rules', async () => {
    for (const g of [{ name: 'a', phone: '0559876543', amount: 24_99 }, { name: 'a', phone: '0559876543', amount: 5000_01 }, { name: 'a', phone: '0112223333', amount: 100_00 }, { name: ' ', phone: '0559876543', amount: 100_00 }])
      expect((await w.call('/orders', w.order({ gifts: [g] }))).status).toBe(422);
    expect(w.charges).toHaveLength(0);
  });
  it('US-02 a chosen shop must accept the amount, checked before charging', async () => {
    const r = await w.call('/orders', w.order({ merchantId: 'wadi', gifts: [{ name: 'a', phone: '0559876543', amount: 50_00 }] }));
    expect(r.data.error).toBe('below_shop_minimum');
    expect(w.charges).toHaveLength(0);
  });
  it('US-03 holds a scheduled gift until its time and refuses the past', async () => {
    const { data: o } = await w.call('/orders', w.order({ sendAt: '2026-12-27T08:00' }));
    const status = async () => (await w.call(`/orders/${o.token}`)).data.gifts[0].status;
    expect(await status()).toBe('scheduled');
    expect(w.inbox('6543')).toHaveLength(0);
    await w.days(1); expect(await status()).toBe('scheduled');
    await w.days(1); expect(await status()).toBe('delivered');
    expect((await w.call('/orders', w.order({ sendAt: '2026-12-01T08:00' }))).data.error).toBe('time_in_past');
  });
  it('US-04 sends many gifts in one payment, or none if a row is bad', async () => {
    const people = Array.from({ length: 20 }, (_, i) => ({ name: `طفل ${i}`, phone: `05500010${10 + i}`, amount: (i + 1) * 25_00 }));
    const { data: o } = await w.call('/orders', w.order({ gifts: people, occasion: 'eid_fitr' }));
    expect((await w.call(`/orders/${o.token}`)).data.gifts).toHaveLength(20);
    expect(w.charges.map((x) => x.amount)).toEqual([5250_00]);
    const bad = await w.call('/orders', w.order({ gifts: [...people.slice(0, 2), { name: 'x', phone: '1', amount: 25_00 }] }));
    expect(bad.data.detail.fields).toEqual(['gifts.2.phone']);
    expect((await w.call('/orders', w.order({ gifts: [...people, people[0]] }))).status).toBe(422);
    expect(w.charges).toHaveLength(1);
  });
  it('US-05 repeating a payment never charges or creates twice', async () => {
    const body = w.order();
    const [a, b] = await Promise.all([w.call('/orders', body), w.call('/orders', body)]);
    const d = await w.call('/orders', body);
    expect(new Set([a.data.token, b.data.token, d.data.token]).size).toBe(1);
    expect(w.charges).toHaveLength(1);
    expect((await w.call('/orders', { ...body, payerPhone: '0550000009' })).status).toBe(409);
  });
  it('US-05 a declined payment sends nothing and can be retried', async () => {
    const body = w.order();
    expect((await w.call('/orders', { ...body, simulateDecline: true })).status).toBe(402);
    expect(w.inbox('6543')).toHaveLength(0);
    expect((await w.call('/orders', body)).status).toBe(200);
  });
});

describe('after sending', () => {
  it('US-06 a shared tracking link is read-only and hides the number', async () => {
    const { o, id } = await w.landed();
    const t = (await w.call(`/orders/${o.token}`)).data;
    expect(t.canManage).toBe(false);
    expect(t.gifts[0].phone).toBeNull();
    expect((await w.call(`/orders/${o.token}/gifts/${id}/cancel`, {})).status).toBe(403);
    expect((await w.call(`/orders/${o.token}/gifts/${id}/number`, { phone: '0501111111' })).status).toBe(403);
  });
  it('US-07 falls back to SMS when WhatsApp fails', async () => {
    const { data: o } = await w.call('/orders', w.order({ gifts: [{ name: 'أمي', phone: '0559870001', amount: 100_00 }] }));
    expect((await w.call(`/orders/${o.token}`)).data.gifts[0].status).toBe('delivered');
    expect(w.inbox('0001').map((m) => [m.channel, m.status])).toEqual([['sms', 'delivered'], ['whatsapp', 'failed']]);
  });
  it('US-07 a wrong number alerts the sender, who fixes it; the old link dies', async () => {
    const { data: o } = await w.call('/orders', w.order({ gifts: [{ name: 'فهد', phone: '0559870000', amount: 100_00 }] }));
    const mk = { 'x-manage-key': o.manageKey };
    const g = (await w.call(`/orders/${o.token}`, undefined, mk)).data.gifts[0];
    expect(g.status).toBe('failed');
    expect(w.inbox('4567')[0]!.kind).toBe('failed');
    const old = w.inbox('0000')[0]!.link;
    expect((await w.call(`/orders/${o.token}/gifts/${g.id}/number`, { phone: '0559876543' }, mk)).status).toBe(200);
    expect((await w.call(`/orders/${o.token}`)).data.gifts[0].status).toBe('delivered');
    expect((await w.call(old)).status).toBe(404);
    expect((await w.call(w.inbox('6543')[0]!.link)).status).toBe(200);
  });
  it('US-07 changing the number after opening locks out the first reader', async () => {
    const { o, id, mk, vk, link } = await w.landed();
    await w.call(`/orders/${o.token}/gifts/${id}/number`, { phone: '0551112222' }, mk);
    expect((await w.call(`/g/${link}/claim`, { parts: [{ merchantId: 'rakwa', amount: 300_00 }] }, vk)).status).toBe(404);
  });
  it('US-07 can reschedule before sending but not after; resend is limited', async () => {
    const { data: o } = await w.call('/orders', w.order({ sendAt: '2026-12-27T08:00' }));
    const mk = { 'x-manage-key': o.manageKey };
    const id = (await w.call(`/orders/${o.token}`)).data.gifts[0].id;
    const at = (sendAt: string) => w.call(`/orders/${o.token}/gifts/${id}/time`, { sendAt }, mk);
    expect((await at('2026-12-26T08:00')).status).toBe(200);
    await w.days(1);
    expect((await at('2026-12-29T08:00')).data.error).toBe('already_sent');
    const again = () => w.call(`/orders/${o.token}/gifts/${id}/resend`, {}, mk);
    for (let i = 0; i < 3; i++) expect((await again()).status).toBe(200);
    expect((await again()).status).toBe(429);
  });
  it('US-08 refunds in full until claimed, then refuses', async () => {
    const a = await w.landed();
    expect((await w.call(`/orders/${a.o.token}/gifts/${a.id}/cancel`, {}, a.mk)).status).toBe(200);
    await w.days(1);
    expect(w.refunds.map((r) => r.amount)).toEqual([300_00]);
    expect((await w.call(`/g/${a.link}`, undefined, a.vk)).data).toMatchObject({ returned: true, gift: null });
    expect((await w.call(`/g/${a.link}/claim`, { parts: [{ merchantId: 'rakwa', amount: 300_00 }] }, a.vk)).data.error).toBe('already_returned');
    expect((await w.call(`/orders/${a.o.token}/gifts/${a.id}/cancel`, {}, a.mk)).data.error).toBe('already_returned');

    const b = await w.landed();
    await w.call(`/g/${b.link}/claim`, { parts: [{ merchantId: 'rakwa', amount: 300_00 }] }, b.vk);
    expect((await w.call(`/orders/${b.o.token}/gifts/${b.id}/cancel`, {}, b.mk)).data.error).toBe('already_claimed');
  });
  it('US-09 reminds on day 3 and 14, shows its date everywhere, and expires on it, once', async () => {
    const { data: o } = await w.call('/orders', w.order()), mk = { 'x-manage-key': o.manageKey };
    const link = w.inbox('6543')[0]!;
    expect(link.body).toContain('25/12/2028');
    await w.days(700);
    let g = (await w.call(`/orders/${o.token}`)).data.gifts[0];
    expect(g.events.filter((e: any) => e.type === 'reminded')).toHaveLength(2);
    expect(g.status).toBe('delivered');
    expect(new Date(g.expiresAt).toISOString().slice(0, 10)).toBe('2028-12-25');
    await w.days(40);
    g = (await w.call(`/orders/${o.token}`)).data.gifts[0];
    expect(g.status).toBe('expired');
    expect(w.refunds).toHaveLength(0);
    expect((await w.call(link.link)).data).toMatchObject({ expired: true, gift: null });
    expect((await w.call(`${link.link}/open`, { last4: '6543' })).data.error).toBe('gift_expired');
    expect((await w.call(`/orders/${o.token}/gifts/${g.id}/cancel`, {}, mk)).data.error).toBe('gift_expired');
  });
  it('US-09 opening late does not buy more time', async () => {
    const a = await w.landed();
    await w.days(720);
    await w.call(`/g/${a.link}/claim`, { parts: [{ merchantId: 'rakwa', amount: 300_00 }] }, a.vk);
    const card = (await w.call(`/g/${a.link}`, undefined, a.vk)).data.gift.cards[0];
    expect(new Date(card.expiresAt).toISOString().slice(0, 10)).toBe('2028-12-25');
  });
  it('US-10 signs in by phone, with limited attempts, and can manage from there', async () => {
    const { o, id } = await w.landed();
    await w.call('/otp', { phone: '0551234567' });
    const code = /\d{6}/.exec(w.inbox('4567')[0]!.body)![0];
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) expect((await w.call('/otp/verify', { phone: '0551234567', code: wrong })).status).toBe(401);
    const s = { 'x-session': (await w.call('/otp/verify', { phone: '0551234567', code })).data.session };
    expect((await w.call('/otp/verify', { phone: '0551234567', code })).status).toBe(429);
    expect((await w.call('/mine', undefined, s)).data.orders).toHaveLength(1);
    expect((await w.call(`/orders/${o.token}/gifts/${id}/cancel`, {}, s)).status).toBe(200);
    expect((await w.call('/mine')).status).toBe(401);
  });
  it('US-10 a sign-in code expires', async () => {
    await w.call('/otp', { phone: '0551234567' });
    const code = /\d{6}/.exec(w.inbox('4567')[0]!.body)![0];
    w.c.clockOffset += 5 * 60_000 + 1;
    expect((await w.call('/otp/verify', { phone: '0551234567', code })).status).toBe(401);
  });
});

describe('receiving', () => {
  it('US-11 shows the sender but no amount, message or code before the check', async () => {
    await w.call('/orders', w.order());
    const r = (await w.call(w.inbox('6543')[0]!.link)).data;
    expect(r).toMatchObject({ sender: 'نورة', name: 'فهد', gift: null });
    expect(JSON.stringify(r)).not.toContain('30000');
  });
  it('US-11 locks after 5 wrong tries, even for the right digits, then recovers', async () => {
    await w.call('/orders', w.order());
    const link = w.inbox('6543')[0]!.link;
    for (let i = 0; i < 5; i++) expect((await w.call(`${link}/open`, { last4: '0000' })).status).toBe(401);
    expect((await w.call(`${link}/open`, { last4: '6543' })).status).toBe(429);
    w.c.clockOffset += 15 * 60_000 + 1;
    expect((await w.call(`${link}/open`, { last4: '٦٥٤٣' })).status).toBe(200);
  });
  it('US-12 splits across shops only if the parts match exactly', async () => {
    const { link, vk } = await w.landed();
    const claim = (...parts: [string, number][]) => w.call(`/g/${link}/claim`, { parts: parts.map(([merchantId, amount]) => ({ merchantId, amount })) }, vk);
    expect((await claim(['rakwa', 299_99])).data.error).toBe('split_must_match');
    expect((await claim(['rakwa', 100_00], ['rakwa', 200_00])).data.error).toBe('bad_split');
    expect((await claim(['rakwa', 75_00], ['tamra', 75_00], ['warraq', 75_00], ['dawlab', 75_00])).data.error).toBe('bad_split');
    expect((await claim(['rakwa', 290_00], ['tamra', 10_00])).data.error).toBe('below_shop_minimum');
    expect((await claim(['nope', 300_00])).data.error).toBe('unknown_shop');
    expect((await claim(['rakwa', 100_00], ['nasij', 200_00])).status).toBe(200);
    expect((await claim(['rakwa', 300_00])).data.error).toBe('already_claimed');
  });
  it('US-13 US-06 codes stay available to the recipient, never the sender, and are encrypted at rest', async () => {
    const { link, vk, o, mk } = await w.landed();
    await w.call(`/g/${link}/claim`, { parts: [{ merchantId: 'rakwa', amount: 300_00 }] }, vk);
    const code = (await w.call(`/g/${link}`, undefined, vk)).data.gift.cards[0].code as string;
    expect(code).toMatch(/^\d{12}$/);
    const again = (await w.call(`/g/${link}/open`, { last4: '6543' })).data.viewKey;
    expect((await w.call(`/g/${link}`, undefined, { 'x-view-key': again })).data.gift.cards[0].code).toBe(code);
    expect((await w.call(`/g/${link}`, undefined, vk)).data.gift.cards[0].code).toBe(code);
    expect(JSON.stringify((await w.call(`/orders/${o.token}`, undefined, mk)).data)).not.toContain(code);
    expect(JSON.stringify(w.c.db.all('SELECT * FROM cards'))).not.toContain(code);
  });
  it('US-14 a thank-you reaches the sender once', async () => {
    const { link, vk, o } = await w.landed();
    expect((await w.call(`/g/${link}/thanks`, { text: 'الله يسعدك' }, vk)).status).toBe(200);
    expect((await w.call(`/g/${link}/thanks`, { text: 'مرة ثانية' }, vk)).status).toBe(409);
    expect((await w.call(`/orders/${o.token}`)).data.gifts[0].thanks).toBe('الله يسعدك');
    expect(w.inbox('4567')[0]!.kind).toBe('thanks');
  });
});

describe('qattah', () => {
  const open = async (over = {}) => (await w.call('/pots', { title: 'تخرج سعد', occasion: 'graduation', forName: 'سعد', forPhone: '0553334444', organiserName: 'ريم', organiserPhone: '0552223333', target: 1000_00, closesAt: '2026-12-31T20:00', ...over })).data as { token: string; manageKey: string };
  let k = 0;
  const share = (token: string, amount: number, over = {}) => w.call(`/pots/${token}/shares`, { idem: `share-key-00000${++k}`, name: `صديق ${k}`, wish: 'مبروك', amount, method: 'mada', ...over });

  it('US-15 US-16 US-17 three people give one gift, amounts stay private', async () => {
    const p = await open(), mk = { 'x-manage-key': p.manageKey };
    for (const a of [100_00, 250_00, 50_00]) await share(p.token, a);
    const pub = (await w.call(`/pots/${p.token}`)).data;
    expect(pub).toMatchObject({ collected: null, progress: 40 });
    expect((await w.call(`/pots/${p.token}`, undefined, mk)).data.collected).toBe(400_00);
    expect(pub.shares.every((s: any) => s.amount === null)).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('553334444');
    expect((await w.call(`/pots/${p.token}/send`, { message: '', lang: 'ar' })).status).toBe(403);
    const o = (await w.call(`/pots/${p.token}/send`, { message: 'منا كلنا', lang: 'ar' }, mk)).data;
    expect((await w.call(`/orders/${o.token}`)).data.gifts[0]).toMatchObject({ amount: 400_00, status: 'delivered' });
    expect((await share(p.token, 50_00)).data.error).toBe('pot_closed');
    expect((await w.call(`/pots/${p.token}/send`, { message: '', lang: 'ar' }, mk)).status).toBe(409);
    const link = w.inbox('4444')[0]!.link;
    const vk = { 'x-view-key': (await w.call(`${link}/open`, { last4: '4444' })).data.viewKey };
    expect((await w.call(link, undefined, vk)).data.gift.wishes).toHaveLength(3);
  });
  it('US-17 cancelling refunds each person in full, before or after sending', async () => {
    const a = await open();
    await share(a.token, 120_00); await share(a.token, 80_00);
    await w.call(`/pots/${a.token}/cancel`, {}, { 'x-manage-key': a.manageKey });
    await w.days(1);
    expect(w.refunds.map((r) => r.amount).sort()).toEqual([120_00, 80_00].sort());
    const b = await open();
    await share(b.token, 60_00); await share(b.token, 40_00);
    const o = (await w.call(`/pots/${b.token}/send`, { message: '', lang: 'ar' }, { 'x-manage-key': b.manageKey })).data;
    const id = (await w.call(`/orders/${o.token}`)).data.gifts[0].id;
    await w.call(`/orders/${o.token}/gifts/${id}/cancel`, {}, { 'x-manage-key': o.manageKey });
    await w.days(1);
    expect(w.refunds).toHaveLength(4);
  });
  it('US-16 a repeated share counts once and the pot cannot exceed the gift limit', async () => {
    const p = await open();
    await share(p.token, 100_00, { idem: 'share-key-same-one' }); await share(p.token, 100_00, { idem: 'share-key-same-one' });
    expect((await w.call(`/pots/${p.token}`, undefined, { 'x-manage-key': p.manageKey })).data.collected).toBe(100_00);
    expect((await share(p.token, 4950_00)).data.error).toBe('pot_full');
  });
  it('a pot nobody sends is refunded two weeks after closing', async () => {
    const p = await open();
    await share(p.token, 100_00);
    await w.days(21);
    expect((await w.call(`/pots/${p.token}`)).data.status).toBe('cancelled');
    expect(w.refunds.some((r) => r.amount === 100_00)).toBe(true);
  });
});
