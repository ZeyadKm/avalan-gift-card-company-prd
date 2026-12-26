import { AppError, type Ctx, clearLimit, limit, newSecret, now } from './ctx.ts';
import { checkPassword, randomDigits } from './vault.ts';
import { queue } from './messages.ts';

export interface Staff { id: string; email: string; name_ar: string; name_en: string; role: 'maker' | 'approver' | 'cashier' | 'ops'; org_id: string | null; merchant_id: string | null }
export interface Session { phone?: string; staff?: Staff }
const MIN = 60_000;

function open(c: Ctx, kind: 'phone' | 'staff', subject: string, ms: number) {
  const token = newSecret();
  c.db.run('DELETE FROM sessions WHERE expires_at<?', now(c));
  c.db.insert('sessions', { hash: c.vault.digest(token), kind, subject, expires_at: now(c) + ms });
  return token;
}
export function readSession(c: Ctx, token: string | undefined): Session {
  if (!token) return {};
  const s = c.db.get<{ kind: string; subject: string }>('SELECT kind, subject FROM sessions WHERE hash=? AND expires_at>?', c.vault.digest(token), now(c));
  if (!s) return {};
  if (s.kind === 'phone') return { phone: s.subject };
  return { staff: c.db.get<Staff>('SELECT id,email,name_ar,name_en,role,org_id,merchant_id FROM staff WHERE id=?', s.subject) };
}
export const closeSession = (c: Ctx, token: string | undefined) => { if (token) c.db.run('DELETE FROM sessions WHERE hash=?', c.vault.digest(token)); };

export function requestOtp(c: Ctx, phone: string, from: string) {
  // Per caller first, so a stranger cannot use up someone else's allowance.
  limit(c, `otp-from:${from}`, 20, 60 * MIN);
  limit(c, `otp-send:${from}:${phone}`, 5, 60 * MIN);
  limit(c, `otp-send:${phone}`, 15, 60 * MIN);
  const code = randomDigits(6);
  c.db.tx(() => {
    c.db.run('INSERT INTO otps(phone,hash,expires_at) VALUES(?,?,?) ON CONFLICT(phone) DO UPDATE SET hash=excluded.hash, expires_at=excluded.expires_at',
      phone, c.vault.digest(`${phone}:${code}`), now(c) + 5 * MIN);
    queue(c, { phone, channel: 'sms', kind: 'otp', body: `رمز الدخول إلى أفالان: ${code}\nلا تشاركه مع أحد.` });
  });
  clearLimit(c, `otp-try:${phone}`);
}
export function verifyOtp(c: Ctx, phone: string, code: string) {
  limit(c, `otp-try:${phone}`, 5, 5 * MIN);
  const used = c.db.run('DELETE FROM otps WHERE phone=? AND hash=? AND expires_at>?', phone, c.vault.digest(`${phone}:${code}`), now(c));
  if (!used) throw new AppError('wrong_code', 401);
  return open(c, 'phone', phone, 7 * 24 * 60 * MIN);
}
export function staffLogin(c: Ctx, email: string, password: string, from: string) {
  const key = `login:${from}:${email.toLowerCase()}`;
  limit(c, `login-from:${from}`, 60, 15 * MIN);
  limit(c, key, 8, 15 * MIN);
  const s = c.db.get<{ id: string; pass: string }>('SELECT id, pass FROM staff WHERE email=?', email.toLowerCase());
  // Hash even when the account is unknown, so timing does not reveal which emails exist.
  const ok = checkPassword(password, s?.pass ?? `${'00'.repeat(16)}:${'00'.repeat(32)}`);
  if (!s || !ok) throw new AppError('wrong_login', 401);
  clearLimit(c, key);
  return open(c, 'staff', s.id, 12 * 60 * MIN);
}
export function requireStaff(s: Session, ...roles: Staff['role'][]) {
  if (!s.staff) throw new AppError('sign_in', 401);
  if (!roles.includes(s.staff.role)) throw new AppError('not_allowed', 403);
  return s.staff;
}
