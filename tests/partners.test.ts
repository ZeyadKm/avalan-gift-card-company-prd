import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { world } from './harness.ts';

let w: ReturnType<typeof world>;
beforeEach(() => { w = world(); });
afterEach(() => { expect(w.proof()).toMatchObject({ ok: true }); });

const batch = (csv: string, over = {}) => ({ title: 'عيدية', occasion: 'eid_fitr', message: 'عيدكم مبارك', csv, ...over });

describe('business', () => {
  it('US-18 names every bad row and saves nothing', async () => {
    const h = await w.login('khalid@sadeem.example');
    const csv = 'name,phone,amount\nعلي,0501110001,100\n,0501110002,100\nهدى,12,100\nسعد,0501110003,5\nعلي مكرر,0501110001,100';
    const r = await w.call('/biz/batches', batch(csv), h);
    expect(r.data.error).toBe('list_has_errors');
    expect(r.data.detail.errors.map((e: any) => [e.line, e.field])).toEqual([[3, 'name'], [4, 'phone'], [5, 'amount'], [6, 'duplicate']]);
    expect((await w.call('/biz', undefined, h)).data.batches).toHaveLength(1); // only the seeded one
  });
  it('US-19 needs a second person, even when the maker holds the approver role', async () => {
    const khalid = await w.login('khalid@sadeem.example'), maha = await w.login('maha@sadeem.example');
    const own = (await w.call('/biz/batches', batch('علي,0501110001,100'), maha)).data.id;
    expect((await w.call(`/biz/batches/${own}/decide`, { approve: true }, maha)).data.error).toBe('needs_second_person');
    expect((await w.call(`/biz/batches/${own}/decide`, { approve: true }, khalid)).status).toBe(403);
    const his = (await w.call('/biz/batches', batch('علي,0501110001,100'), khalid)).data.id;
    expect(w.inbox('0001')).toHaveLength(0);
    expect((await w.call(`/biz/batches/${his}/decide`, { approve: true }, maha)).status).toBe(200);
    expect(w.inbox('0001').length).toBeGreaterThan(0);
    expect((await w.call(`/biz/batches/${his}/decide`, { approve: true }, maha)).status).toBe(409);
  });
  it('US-19 insufficient balance blocks approval and changes nothing', async () => {
    const khalid = await w.login('khalid@sadeem.example'), maha = await w.login('maha@sadeem.example');
    const id = (await w.call('/biz/batches', batch(Array.from({ length: 6 }, (_, i) => `م${i},05011100${10 + i},5000`).join('\n')), khalid)).data.id;
    expect((await w.call(`/biz/batches/${id}/decide`, { approve: true }, maha)).data.error).toBe('low_balance');
    expect((await w.call('/biz', undefined, maha)).data.balance).toBe(25_000_00);
    expect((await w.call(`/biz/batches/${id}`, undefined, maha)).data).toMatchObject({ status: 'pending', receipt: null });
  });
  it('US-20 a company pays the value of the gifts and nothing else', async () => {
    const khalid = await w.login('khalid@sadeem.example'), maha = await w.login('maha@sadeem.example');
    const id = (await w.call('/biz/batches', batch('علي,0501110001,1000\nهدى,0501110002,500'), khalid)).data.id;
    await w.call(`/biz/batches/${id}/decide`, { approve: true }, maha);
    expect((await w.call(`/biz/batches/${id}`, undefined, maha)).data).toMatchObject({ face: 1500_00, receipt: { no: 'AVL-00001' } });
    expect((await w.call('/biz', undefined, maha)).data.balance).toBe(25_000_00 - 1500_00);
  });
  it('US-21 unclaimed staff gifts expire; ones taken back in time return to the balance', async () => {
    const khalid = await w.login('khalid@sadeem.example'), maha = await w.login('maha@sadeem.example');
    const id = (await w.call('/biz/batches', batch('علي,0501110005,1000\nهدى,0501110006,500'), khalid)).data.id;
    await w.call(`/biz/batches/${id}/decide`, { approve: true }, maha);
    const people = (await w.call(`/biz/batches/${id}`, undefined, maha)).data.people;
    await w.call(`/biz/batches/${id}/gifts/${people[1].id}`, { action: 'cancel' }, maha);
    await w.days(732);
    const again = await w.login('maha@sadeem.example'), ops = await w.login('ops@avalan.example');
    expect((await w.call('/biz', undefined, again)).data.balance).toBe(25_000_00 - 1000_00);
    expect((await w.call(`/biz/batches/${id}/gifts/${people[0].id}`, { action: 'cancel' }, again)).data.error).toBe('gift_expired');
    expect((await w.call('/ops', undefined, ops)).data.income).toEqual({ gifts: 1000_00, cards: 0 });
  });
});

describe('shops and operations', () => {
  const card = async (shop = 'rakwa', amount = 300_00) => {
    const { link, vk } = await w.landed({ gifts: [{ name: 'فهد', phone: '0559876543', amount }] });
    await w.call(`/g/${link}/claim`, { parts: [{ merchantId: shop, amount }] }, vk);
    const code = async () => (await w.call(`/g/${link}`, undefined, vk)).data.gift.cards[0];
    return { code: (await code()).code as string, card: code };
  };
  it('US-22 takes part, then the rest, and never more', async () => {
    const h = await w.login('sami@rakwa.example'), k = await card();
    const take = (amount: number, idem: string) => w.call('/till/redeem', { code: k.code, amount, idem }, h);
    expect((await take(120_00, 'till-key-00000001')).data).toEqual({ taken: 120_00, balance: 180_00 });
    expect((await take(120_00, 'till-key-00000001')).data).toEqual({ taken: 120_00, balance: 180_00 });
    expect((await take(50_00, 'till-key-00000001')).status).toBe(409);
    expect((await k.card()).balance).toBe(180_00);
    expect((await take(180_01, 'till-key-00000002')).data.error).toBe('not_enough_balance');
    expect((await take(180_00, 'till-key-00000003')).data.balance).toBe(0);
    expect((await take(1, 'till-key-00000004')).data.error).toBe('not_enough_balance');
  });
  it('US-22 refuses another shop\'s code and expired cards, and stops guessing', async () => {
    const h = await w.login('sami@rakwa.example'), other = await card('tamra'), own = await card();
    expect((await w.call('/till/check', { code: other.code }, h)).data.error).toBe('code_not_found');
    for (let i = 0; i < 9; i++) await w.call('/till/check', { code: String(i).repeat(12) }, h);
    expect((await w.call('/till/check', { code: own.code }, h)).status).toBe(429);
    w.c.clockOffset += 11 * 60_000;
    expect((await w.call('/till/check', { code: own.code }, h)).data.balance).toBe(300_00);
    w.c.clockOffset += 740 * 86_400_000;
    const later = await w.login('sami@rakwa.example');
    expect((await w.call('/till/check', { code: own.code }, later)).data.error).toBe('card_expired');
  });
  it('US-23 US-24 a shop is paid everything spent with it, and settles to zero', async () => {
    const h = await w.login('sami@rakwa.example'), ops = await w.login('ops@avalan.example'), k = await card();
    await w.call('/till/redeem', { code: k.code, amount: 200_00, idem: 'till-key-00000009' }, h);
    expect((await w.call('/till', undefined, h)).data).toMatchObject({ spent: 200_00, payable: 200_00, settled: 0 });
    const pay = () => w.call('/ops/settle', { merchantId: 'rakwa' }, ops);
    expect((await pay()).status).toBe(200);
    expect((await pay()).status).toBe(409);
    expect((await w.call('/till', undefined, h)).data).toMatchObject({ payable: 0, settled: 200_00 });
  });
  it('US-26 only what is unspent at expiry becomes income, once, and the shop keeps what it earned', async () => {
    const h = await w.login('sami@rakwa.example'), k = await card();
    await w.call('/till/redeem', { code: k.code, amount: 260_00, idem: 'till-key-00000026' }, h);
    const income = async () => (await w.call('/ops', undefined, await w.login('ops@avalan.example'))).data.income;
    await w.days(700);
    expect(await income()).toEqual({ gifts: 0, cards: 0 });
    await w.days(40);
    expect(await income()).toEqual({ gifts: 0, cards: 40_00 });
    expect(await k.card()).toMatchObject({ balance: 0, expired: true });
    expect((await w.call('/till', undefined, await w.login('sami@rakwa.example'))).data.payable).toBe(260_00);
  });
  it('US-25 lists stuck gifts with masked numbers, to operations only', async () => {
    await w.call('/orders', w.order({ gifts: [{ name: 'فهد', phone: '0559870000', amount: 100_00 }] }));
    const ops = await w.login('ops@avalan.example'), cashier = await w.login('sami@rakwa.example');
    expect((await w.call('/ops', undefined, ops)).data.stuck).toMatchObject([{ phone: '05• ••• 0000' }]);
    expect((await w.call('/ops', undefined, cashier)).status).toBe(403);
    expect((await w.call('/ops')).status).toBe(401);
    expect((await w.call('/biz', undefined, cashier)).status).toBe(403);
    expect((await w.call('/staff/login', { email: 'ops@avalan.example', password: 'nope' })).status).toBe(401);
  });
});
