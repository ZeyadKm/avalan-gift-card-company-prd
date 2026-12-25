/** Rules both the client and the server must agree on. Money is always integer halalas. */
export const MIN_GIFT = 25_00;
export const MAX_GIFT = 5_000_00; // Launch gate: SAMA's simple-KYC limit may force this down.
export const MIN_SHARE = 10_00;
export const MAX_RECIPIENTS = 20;
export const MAX_SHOPS_PER_GIFT = 3;
export const RETURN_AFTER_DAYS = 90;
export const POT_GRACE_DAYS = 14;
export const REMINDER_DAYS = [3, 14];
export const CARD_MONTHS = 24;
export const BUSINESS_FEE_BPS = 200;
export const VAT_BPS = 1500;
export const DAY = 86_400_000;

export const PAY_METHODS = ['mada', 'apple_pay', 'stc_pay', 'card'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export const OCCASIONS = [
  'birthday', 'graduation', 'newborn', 'wedding', 'eid_fitr', 'eid_adha',
  'ramadan', 'national_day', 'founding_day', 'thanks', 'just_because',
] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const GIFT_STATUSES = ['scheduled', 'sent', 'delivered', 'failed', 'opened', 'claimed', 'returned'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

/** Percentage in basis points, rounded half up to the nearest halala. */
export const bps = (amount: number, points: number) => Math.round((amount * points) / 10_000);

/** ٠١٢ and ۰۱۲ to 012. */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
   .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** Any common way of writing a Saudi mobile to 9665XXXXXXXX, or null. */
export function normalisePhone(input: string): string | null {
  let d = latinDigits(input).replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('966')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^5\d{8}$/.test(d) ? `966${d}` : null;
}
export const localPhone = (p: string) => `0${p.slice(3, 5)} ${p.slice(5, 8)} ${p.slice(8)}`;
export const maskPhone = (p: string) => `05• ••• ${p.slice(-4)}`;

/** "1,250.50" or "١٢٥٠٫٥" to halalas, or null. */
export function parseAmount(input: string | number): number | null {
  const s = latinDigits(String(input)).replace(/٫/g, '.').replace(/[,٬\s]/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Riyadh has no daylight saving, so a wall-clock time is always +03:00. */
export const riyadhToEpoch = (local: string) => {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(local);
  return m ? Date.parse(`${m[1]}:00+03:00`) : NaN;
};
export const epochToRiyadh = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 16);

export interface CsvRow { line: number; name: string; phone: string; amount: string }
/** Accepts commas, semicolons or tabs, quoted fields, and an optional header row. */
export function parseCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const sep = raw.includes('\t') ? '\t' : raw.includes(';') ? ';' : ',';
    const cells: string[] = [];
    let cur = '', quoted = false;
    for (const ch of raw) {
      if (ch === '"') quoted = !quoted;
      else if (ch === sep && !quoted) { cells.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    cells.push(cur.trim());
    const [name = '', phone = '', amount = ''] = cells;
    const header = rows.length === 0 && !/[\d٠-٩]/.test(phone + amount);
    if (!header) rows.push({ line: i + 1, name, phone, amount });
  });
  return rows;
}
