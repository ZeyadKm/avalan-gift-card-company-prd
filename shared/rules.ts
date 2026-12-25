/** Rules both the client and the server must agree on. Money is always integer halalas. */
export const MIN_GIFT = 25_00;
export const MAX_GIFT = 5_000_00; // Launch gate: SAMA's simple-KYC limit may force this down.
export const MIN_SHARE = 10_00;
export const MAX_RECIPIENTS = 20;
export const MAX_SHOPS_PER_GIFT = 3;
export const POT_GRACE_DAYS = 14;
export const REMINDER_DAYS = [3, 14];
/** How far ahead a gift can be dated, and how long a pot can stay open. */
export const MAX_AHEAD_DAYS = 365;
export const POT_MAX_DAYS = 90;
/** One date for the whole gift, counted from the day it is sent. What is unspent by then becomes Avalan's income, its only income. SAMA 2.4.5: within 2 years. */
export const VALID_MONTHS = 24;
export const validUntil = (sentAt: number) => { const d = new Date(sentAt); d.setUTCMonth(d.getUTCMonth() + VALID_MONTHS); return d.getTime(); };
export const DAY = 86_400_000;

export const PAY_METHODS = ['mada', 'apple_pay', 'stc_pay', 'card'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export const OCCASIONS = [
  'birthday', 'graduation', 'newborn', 'wedding', 'eid_fitr', 'eid_adha',
  'ramadan', 'national_day', 'founding_day', 'thanks', 'just_because',
] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const GIFT_STATUSES = ['scheduled', 'sent', 'delivered', 'failed', 'opened', 'claimed', 'returned', 'expired'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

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
/** Anything a phone would turn into a link. */
export const hasLink = (s: string) => /:\/\/|www\.|[\p{L}\d-]{2,}\.[a-z]{2,}/iu.test(s);
export const isPlainName = (s: string) => !hasLink(s) && !/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069/@\\]/u.test(s) && !/(\d[\s-]*){7}/.test(latinDigits(s));
export const localPhone = (p: string) => `0${p.slice(3, 5)} ${p.slice(5, 8)} ${p.slice(8)}`;
export const maskPhone = (p: string) => `05• ••• ${p.slice(-4)}`;

/** "1,250.50" or "١٢٥٠٫٥" to halalas, or null. */
export function parseAmount(input: string | number): number | null {
  const s = latinDigits(String(input)).trim().replace(/٫/g, '.').replace(/٬/g, ',');
  // A comma counts only as a thousands separator. "25,50" is refused, never read as 2,550.
  if (!/^(\d{1,9}|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s.replace(/,/g, '')) * 100);
}

/** Riyadh has no daylight saving, so a wall-clock time is always +03:00. */
export const riyadhToEpoch = (local: string) => {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(local);
  return m ? Date.parse(`${m[1]}:00+03:00`) : NaN;
};
export const epochToRiyadh = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 16);

const HEADER = /name|phone|mobile|amount|value|اسم|جوال|هاتف|رقم|مبلغ|قيمة/i;
export interface CsvRow { line: number; name: string; phone: string; amount: string }
/** Accepts commas, semicolons or tabs, quoted fields, and an optional header row. */
export function parseCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let first = true;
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
    // Only the first line can be a header, and only if it reads like one. Anything else is a row to check.
    const header = first && HEADER.test(cells.join(' ')) && !/\d/.test(latinDigits(phone + amount));
    first = false;
    if (!header) rows.push({ line: i + 1, name, phone, amount });
  });
  return rows;
}
