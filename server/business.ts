import { BUSINESS_FEE_BPS, MAX_GIFT, MIN_GIFT, type Occasion, VAT_BPS, bps, isPlainName, normalisePhone, parseAmount, parseCsv } from '../shared/rules.ts';
import type { Session, Staff } from './auth.ts';
import { AppError, type Ctx, audit, newId, now } from './ctx.ts';
import { cancel, changeNumber, checkTime, createOrder, resend } from './gifts.ts';
import { owed, post } from './ledger.ts';

const MAX_ROWS = 2000;
export const SELLER = { name: 'Avalan', nameAr: 'أفالان', vatNo: '300000000000003' }; // Sample number; replace on registration.

/** US-18. Checks every row and names what is wrong with each. */
export function checkCsv(csv: string) {
  const parsed = parseCsv(csv);
  const errors: { line: number; field: 'name' | 'phone' | 'amount' | 'duplicate'; value: string }[] = [];
  const rows: { name: string; phone: string; amount: number }[] = [];
  const phones = new Map<string, number>();
  for (const r of parsed) {
    const phone = normalisePhone(r.phone), amount = parseAmount(r.amount), name = r.name.slice(0, 60);
    if (!name || !isPlainName(name)) errors.push({ line: r.line, field: 'name', value: r.name });
    if (!phone) errors.push({ line: r.line, field: 'phone', value: r.phone });
    else if (phones.has(phone)) errors.push({ line: r.line, field: 'duplicate', value: String(phones.get(phone)) });
    else phones.set(phone, r.line);
    if (amount === null || amount < MIN_GIFT || amount > MAX_GIFT) errors.push({ line: r.line, field: 'amount', value: r.amount });
    if (name && phone && amount !== null) rows.push({ name, phone, amount });
  }
  const face = rows.reduce((s, r) => s + r.amount, 0), fee = bps(face, BUSINESS_FEE_BPS), vat = bps(fee, VAT_BPS);
  return { count: parsed.length, tooMany: parsed.length > MAX_ROWS, errors, rows, face, fee, vat, total: face + fee + vat };
}

interface Batch { id: string; org_id: string; title: string; occasion: Occasion; message: string; send_at: number; face: number; fee: number; vat: number; created_by: string; status: 'pending' | 'approved' | 'rejected'; decided_by: string | null; decided_at: number | null; invoice_no: number | null; created_at: number }

export function submitBatch(c: Ctx, s: Staff, r: { title: string; occasion: Occasion; message: string; sendAt: number; csv: string }) {
  const k = checkCsv(r.csv);
  if (!k.count) throw new AppError('empty_list');
  if (k.tooMany) throw new AppError('list_too_long', 422, { max: MAX_ROWS });
  if (k.errors.length) throw new AppError('list_has_errors', 422, { errors: k.errors });
  checkTime(c, r.sendAt);
  const id = newId('bat');
  c.db.tx(() => {
    c.db.insert('batches', { id, org_id: s.org_id, title: r.title, occasion: r.occasion, message: r.message, send_at: r.sendAt, face: k.face, fee: k.fee, vat: k.vat, created_by: s.id, created_at: now(c) });
    for (const row of k.rows) c.db.insert('batch_rows', { batch_id: id, ...row });
    audit(c, s.id, 'batch.submit', id);
  });
  return { id };
}

const mine = (c: Ctx, s: Staff, id: string) => {
  const b = c.db.get<Batch>('SELECT * FROM batches WHERE id=? AND org_id=?', id, s.org_id);
  if (!b) throw new AppError('not_found', 404);
  return b;
};

/** US-19. The role allows approving; being a different person is a separate rule. */
export function decideBatch(c: Ctx, s: Staff, id: string, approve: boolean) {
  c.db.tx(() => {
    const b = mine(c, s, id);
    if (b.status !== 'pending') throw new AppError('already_decided', 409);
    if (approve && b.created_by === s.id) throw new AppError('needs_second_person', 403);
    const total = b.face + b.fee + b.vat, account = `org:${b.org_id}` as const;
    if (approve && owed(c, account) < total) throw new AppError('low_balance', 422, { short: total - owed(c, account) });
    const invoice = approve ? c.db.get<{ n: number }>('SELECT COALESCE(MAX(invoice_no),0)+1 n FROM batches')!.n : null;
    c.db.run('UPDATE batches SET status=?, decided_by=?, decided_at=?, invoice_no=? WHERE id=?', approve ? 'approved' : 'rejected', s.id, now(c), invoice, id);
    audit(c, s.id, approve ? 'batch.approve' : 'batch.reject', id);
    if (!approve) return;
    const org = c.db.get<{ name_ar: string }>('SELECT name_ar FROM orgs WHERE id=?', b.org_id)!;
    const rows = c.db.all<{ name: string; phone: string; amount: number }>('SELECT * FROM batch_rows WHERE batch_id=?', id);
    createOrder(c, {
      kind: 'business', idem: `batch_${id}`, payerName: org.name_ar, orgId: b.org_id, batchId: id,
      gifts: rows.map((r) => ({ name: r.name, phone: r.phone, amount: r.amount, occasion: b.occasion, message: b.message, lang: 'ar' as const, sendAt: b.send_at })),
    });
    post(c, 'batch approved', id, [[account, total], ['gifts_owed', -b.face], ['fees', -b.fee], ['vat', -b.vat]]);
  });
}

/**
 * US-07 for companies. Only an approver may act, because a new number moves approved money to another person.
 * For the same reason the number can change only when delivery has failed. Every action is in the audit log.
 */
export function fixGift(c: Ctx, s: Staff, batchId: string, giftId: string, r: { action: 'number' | 'resend' | 'cancel'; phone?: string }) {
  mine(c, s, batchId);
  const o = c.db.get<{ token: string }>('SELECT token FROM orders WHERE batch_id=?', batchId);
  const g = c.db.get<{ status: string }>('SELECT g.status FROM gifts g JOIN orders o ON o.id=g.order_id WHERE g.id=? AND o.batch_id=?', giftId, batchId);
  if (!o || !g) throw new AppError('not_found', 404);
  const as: Session = { staff: s };
  if (r.action === 'cancel') cancel(c, o.token, giftId, undefined, as);
  else if (r.action === 'resend') resend(c, o.token, giftId, undefined, as);
  else if (g.status !== 'failed' || !r.phone) throw new AppError('number_works', 409);
  else changeNumber(c, o.token, giftId, r.phone, undefined, as);
  audit(c, s.id, `gift.${r.action}`, giftId);
}

export function creditCompany(c: Ctx, orgId: string, amount: number) {
  c.db.insert('transfers', { id: newId('trf'), kind: 'topup', party: orgId, amount, at: now(c) });
  post(c, 'company top-up', orgId, [['cash', amount], [`org:${orgId}`, -amount]]);
}
export function topUp(c: Ctx, s: Staff, amount: number) {
  c.db.tx(() => { creditCompany(c, s.org_id!, amount); audit(c, s.id, 'balance.topup', String(amount)); });
}

export function overview(c: Ctx, s: Staff) {
  const org = c.db.get<{ name_ar: string; name_en: string }>('SELECT name_ar, name_en FROM orgs WHERE id=?', s.org_id)!;
  const batches = c.db.all<Batch & { people: number; maker_ar: string; maker_en: string }>(
    `SELECT b.*, (SELECT COUNT(*) FROM batch_rows r WHERE r.batch_id=b.id) people, s.name_ar maker_ar, s.name_en maker_en
     FROM batches b JOIN staff s ON s.id=b.created_by WHERE b.org_id=? ORDER BY b.created_at DESC, b.rowid DESC`, s.org_id);
  return {
    org: { ar: org.name_ar, en: org.name_en }, balance: owed(c, `org:${s.org_id!}`),
    batches: batches.map((b) => ({
      id: b.id, title: b.title, status: b.status, people: b.people, total: b.face + b.fee + b.vat, sendAt: b.send_at, maker: { ar: b.maker_ar, en: b.maker_en }, mine: b.created_by === s.id,
      progress: Object.fromEntries(c.db.all<{ status: string; n: number }>('SELECT g.status, COUNT(*) n FROM gifts g JOIN orders o ON o.id=g.order_id WHERE o.batch_id=? GROUP BY g.status', b.id).map((x) => [x.status, x.n])),
    })),
  };
}

const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
/** ZATCA QR payload: tag, length, value for seller, VAT number, time, total and VAT. */
export function zatcaQr(f: { seller: string; vatNo: string; at: number; total: number; vat: number }) {
  const out: number[] = [];
  [f.seller, f.vatNo, new Date(f.at).toISOString().replace(/\.\d+/, ''), (f.total / 100).toFixed(2), (f.vat / 100).toFixed(2)].forEach((v, i) => {
    const b = new TextEncoder().encode(v);
    out.push(i + 1, b.length, ...b);
  });
  return b64(out);
}

export function batchDetail(c: Ctx, s: Staff, id: string) {
  const b = mine(c, s, id);
  const org = c.db.get<{ name_ar: string; name_en: string; vat_no: string }>('SELECT * FROM orgs WHERE id=?', b.org_id)!;
  const gifts = c.db.all<{ id: string; name: string; phone: string; amount: number; status: string }>('SELECT g.id, g.name, g.phone, g.amount, g.status FROM gifts g JOIN orders o ON o.id=g.order_id WHERE o.batch_id=? ORDER BY g.rowid', id);
  const people = gifts.length ? gifts : c.db.all<{ name: string; phone: string; amount: number }>('SELECT name, phone, amount FROM batch_rows WHERE batch_id=?', id).map((r) => ({ ...r, id: null, status: null }));
  return {
    id, title: b.title, occasion: b.occasion, message: b.message, status: b.status, sendAt: b.send_at, face: b.face, fee: b.fee, vat: b.vat, mine: b.created_by === s.id,
    people: people.map((p) => ({ id: p.id, name: p.name, last4: p.phone.slice(-4), amount: p.amount, status: p.status })),
    invoice: b.invoice_no === null ? null : {
      no: `AVL-${String(b.invoice_no).padStart(5, '0')}`, at: b.decided_at!, seller: SELLER, buyer: { ar: org.name_ar, en: org.name_en, vatNo: org.vat_no },
      qr: zatcaQr({ seller: SELLER.nameAr, vatNo: SELLER.vatNo, at: b.decided_at!, total: b.fee + b.vat, vat: b.vat }),
    },
  };
}
