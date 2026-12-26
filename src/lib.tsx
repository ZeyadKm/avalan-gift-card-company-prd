import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Occasion } from '../shared/rules.ts';

/** No server: the API and its database run in this browser. True for the static site and for the single file. */
export const DEMO = import.meta.env.MODE === 'demo' || import.meta.env.MODE === 'pages';

/* ---------- Storage that survives private mode and sandboxed frames ---------- */
const memory = new Map<string, string>();
export const keep = {
  get(k: string) { try { return localStorage.getItem(`avalan:${k}`) ?? memory.get(k) ?? null; } catch { return memory.get(k) ?? null; } },
  set(k: string, v: string) { memory.set(k, v); try { localStorage.setItem(`avalan:${k}`, v); } catch { /* memory is enough */ } },
  drop(k: string) { memory.delete(k); try { localStorage.removeItem(`avalan:${k}`); } catch { /* same */ } },
};

/* ---------- API ---------- */
export class ApiError extends Error { constructor(public code: string, public detail: any) { super(code); } }
let backend: Promise<(p: string, i: RequestInit) => Response | Promise<Response>> | undefined;
/** Signed in per tab, so one tab can be the sender and another the shop. */
const seat = { get() { try { return sessionStorage.getItem('avalan:session') ?? ''; } catch { return ''; } }, set(v: string) { try { sessionStorage.setItem('avalan:session', v); } catch { /* this page only */ } } };
let demoSession = DEMO ? seat.get() : '';
export async function api<T = unknown>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const init: RequestInit = { method: body === undefined ? 'GET' : 'POST', headers: { ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) };
  let r: Response;
  try {
    if (DEMO) {
      backend ??= import('./demo-backend.ts').then((m) => m.startDemo());
      r = await (await backend)(`/api${path}`, { ...init, headers: { ...init.headers, ...(demoSession && { 'x-session': demoSession }) } });
    } else r = await fetch(`/api${path}`, init);
  } catch (e) { if (DEMO) console.error(e); throw new ApiError('offline', null); }
  const data = await r.json().catch(() => ({ error: 'server_error' }));
  if (!r.ok) throw new ApiError(data.error, data.detail);
  if (DEMO && data.session) seat.set(demoSession = data.session);
  if (DEMO && path === '/logout') seat.set(demoSession = '');
  return data;
}
/** Sandbox only: throw this browser's copy away and begin again. */
export async function startOver() {
  if (!DEMO) return;
  (await import('./demo-backend.ts')).forget(); seat.set('');
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('avalan:') && k !== 'avalan:lang') localStorage.removeItem(k); } catch { /* nothing was kept */ }
  location.reload();
}
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
/** A manage key proves this browser paid. It is never part of a link. */
export const manageHeader = (token: string): Record<string, string> => { const k = keep.get(`manage:${token}`); return k ? { 'x-manage-key': k } : {}; };

/** The same request keeps its key, so a retry is never charged twice. Any edit gets a new one. */
export function useOnce() {
  const last = useRef({ of: '', key: '' });
  return { key: (request: unknown) => { const of = JSON.stringify(request); if (last.current.of !== of) last.current = { of, key: newKey() }; return last.current.key; }, done: () => { last.current = { of: '', key: '' }; } };
}
export function useLoad<T>(path: string | null, headers?: () => Record<string, string>, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const h = useRef(headers); h.current = headers;
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api<T>(path, undefined, h.current?.())); setError(null); } catch (e) { setError(e as ApiError); }
  }, [path]);
  useEffect(() => {
    setData(null); setError(null); void reload();
    if (!pollMs) return;
    const t = setInterval(() => { if (!document.hidden) void reload(); }, pollMs);
    return () => clearInterval(t);
  }, [reload, pollMs]);
  return { data, error, reload };
}
/** Wraps an action with a busy flag and a readable error. */
export function useAction() {
  const { l } = useLang();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const act = async (fn: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true); setProblem('');
    try { await fn(); return true; } catch (e) { setProblem(explain(e, l)); return false; } finally { setBusy(false); }
  };
  return { busy, problem, setProblem, act };
}

/* ---------- Language ---------- */
export type Lang = 'ar' | 'en';
type L = (ar: string, en: string) => string;
const LangCtx = createContext<{ lang: Lang; l: L; setLang: (x: Lang) => void }>(null!);
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => (keep.get('lang') === 'en' ? 'en' : 'ar'));
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }, [lang]);
  const v = useMemo(() => ({ lang, l: ((ar, en) => (lang === 'ar' ? ar : en)) as L, setLang: (x: Lang) => { keep.set('lang', x); set(x); } }), [lang]);
  return <LangCtx.Provider value={v}>{children}</LangCtx.Provider>;
}
export const useLang = () => useContext(LangCtx);

const whole = new Intl.NumberFormat('en'), cents = new Intl.NumberFormat('en', { minimumFractionDigits: 2 });
/** Whole riyals stay whole; anything else shows both halala digits. */
/** The language a person's own words are in, so they are set in the right type on either version of the page. */
export const script = (s: string): Lang => (/[\u0600-\u06ff]/.test(s) ? 'ar' : 'en');
/** Arabic counts one, two, a few, and many differently. */
const count = (one: string, two: string, few: string, many: string, en1: string, en: string) => (n: number, l: L) => {
  const r = n % 100;
  return l(n === 1 ? one : n === 2 ? two : `${n} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : one.split(' ')[0]}`, `${n} ${n === 1 ? en1 : en}`);
};
export const people = count('شخص واحد', 'شخصان', 'أشخاص', 'شخصاً', 'person', 'people');
export const giftCount = count('هدية واحدة', 'هديتان', 'هدايا', 'هدية', 'gift', 'gifts');
export const figure = (h: number) => (h % 100 ? cents : whole).format((h || 0) / 100);
export const sar = (h: number, l: L) => { const m = h < 0 ? '\u2212' : '', f = figure(Math.abs(h)); return l(`\u2066${m}${f}\u2069 ر.س`, `${m}SAR ${f}`); };
const TZ = 'Asia/Riyadh';
const fmt = (lang: Lang, o: Intl.DateTimeFormatOptions, hijri = false) => new Intl.DateTimeFormat(`${lang === 'ar' ? 'ar-SA' : 'en-GB'}-u-ca-${hijri ? 'islamic-umalqura' : 'gregory'}-nu-latn`, { timeZone: TZ, ...o });
export const day = (ms: number, lang: Lang) => fmt(lang, { day: 'numeric', month: 'long' }).format(ms);
export const fullDay = (ms: number, lang: Lang) => fmt(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ms);
export const longDay = (ms: number, lang: Lang) => fmt(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(ms);
export const hijri = (ms: number, lang: Lang) => fmt(lang, { day: 'numeric', month: 'long', year: 'numeric' }, true).format(ms);
/** Date over time, for narrow columns. */
export const stamp = (ms: number, lang: Lang) => `${fmt(lang, { day: 'numeric', month: 'short' }).format(ms)}\n${fmt(lang, { hour: 'numeric', minute: '2-digit' }).format(ms)}`;
export const moment = (ms: number, lang: Lang) => fmt(lang, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(ms);

export const OCC: Record<Occasion, { ar: string; en: string; wordsAr: string; wordsEn: string }> = {
  birthday: { ar: 'يوم ميلاد', en: 'Birthday', wordsAr: 'كل عام وأنت بخير، وعقبال العمر كله.', wordsEn: 'Happy birthday. Here is to many more.' },
  graduation: { ar: 'تخرّج', en: 'Graduation', wordsAr: 'ألف مبروك التخرج، تعبت ونلت.', wordsEn: 'Congratulations, graduate. You earned it.' },
  newborn: { ar: 'مولود جديد', en: 'New baby', wordsAr: 'مبارك ما جاكم، يتربى بعزكم.', wordsEn: 'Welcome to the little one, and well done to you both.' },
  wedding: { ar: 'زواج', en: 'Wedding', wordsAr: 'بارك الله لكما وجمع بينكما في خير.', wordsEn: 'Wishing you both a lifetime of good days.' },
  eid_fitr: { ar: 'عيد الفطر', en: 'Eid al-Fitr', wordsAr: 'عيدكم مبارك، وهذي عيديتكم.', wordsEn: 'Eid Mubarak. Here is your Eidiya.' },
  eid_adha: { ar: 'عيد الأضحى', en: 'Eid al-Adha', wordsAr: 'عيد أضحى مبارك، وعساكم من عواده.', wordsEn: 'Eid al-Adha Mubarak to you and yours.' },
  ramadan: { ar: 'رمضان', en: 'Ramadan', wordsAr: 'مبارك عليكم الشهر، تقبل الله منا ومنكم.', wordsEn: 'Ramadan Mubarak. May it be a gentle month.' },
  national_day: { ar: 'اليوم الوطني', en: 'National Day', wordsAr: 'كل عام والوطن بخير وأنتم بخير.', wordsEn: 'Happy National Day.' },
  founding_day: { ar: 'يوم التأسيس', en: 'Founding Day', wordsAr: 'يوم تأسيس سعيد، ودام عزك يا وطن.', wordsEn: 'Happy Founding Day.' },
  thanks: { ar: 'شكر', en: 'Thank you', wordsAr: 'شكراً من القلب، ما قصّرت.', wordsEn: 'Thank you. It meant a lot.' },
  just_because: { ar: 'بلا مناسبة', en: 'Just because', wordsAr: 'بلا مناسبة، بس خطرت على بالي.', wordsEn: 'No occasion. You crossed my mind.' },
};
export const CAT: Record<string, [string, string]> = {
  coffee: ['قهوة', 'Coffee'], sweets: ['حلا', 'Sweets'], perfume: ['عطور', 'Perfume'], fashion: ['أزياء', 'Fashion'], books: ['كتب', 'Books'],
  home: ['المنزل', 'Home'], kids: ['أطفال', 'Kids'], electronics: ['إلكترونيات', 'Electronics'], travel: ['رحلات', 'Trips'], sport: ['رياضة', 'Sport'],
};

/** The next date for each fixed occasion, using the Umm al-Qura calendar for the Hijri ones. */
export function comingUp(from: number) {
  const h = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: TZ, month: 'numeric', day: 'numeric' });
  const g = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', { timeZone: TZ, month: 'numeric', day: 'numeric' });
  const md = (f: Intl.DateTimeFormat, t: number) => { const p = f.formatToParts(t); const v = (k: string) => Number(p.find((x) => x.type === k)?.value); return `${v('month')}/${v('day')}`; };
  const want: [Occasion, Intl.DateTimeFormat, string][] = [['ramadan', h, '9/1'], ['eid_fitr', h, '10/1'], ['eid_adha', h, '12/10'], ['founding_day', g, '2/22'], ['national_day', g, '9/23']];
  const out: { occasion: Occasion; at: number; moon: boolean }[] = [];
  for (let i = 1; i <= 366 && out.length < want.length; i++) {
    const t = from + i * 86_400_000;
    for (const [occasion, f, target] of want) if (!out.some((o) => o.occasion === occasion) && md(f, t) === target) out.push({ occasion, at: t, moon: f === h });
  }
  return out;
}

/* ---------- Catalogue ---------- */
export interface Shop { id: string; ar: string; en: string; category: string; aboutAr: string; aboutEn: string; min: number }
interface Catalogue { now: number; sandbox: boolean; shops: Shop[] }
const CatCtx = createContext<Catalogue>({ now: Date.now(), sandbox: true, shops: [] });
export function CatalogueProvider({ children }: { children: ReactNode }) {
  const { data } = useLoad<Catalogue>('/catalogue');
  const v = useMemo(() => data ?? { now: Date.now(), sandbox: true, shops: [] }, [data]);
  return <CatCtx.Provider value={v}>{children}</CatCtx.Provider>;
}
export const useCatalogue = () => useContext(CatCtx);

/** Carries what was typed on the home page into the next step. */
export const draft: { name?: string; amount?: number; occasion?: Occasion; sendAt?: string; many?: boolean } = {};

/* ---------- Errors people can act on ---------- */
export function explain(e: unknown, l: L): string {
  const code = e instanceof ApiError ? e.code : 'server_error', d = e instanceof ApiError ? e.detail : null;
  const M: Record<string, [string, string]> = {
    offline: ['تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة.', 'Could not connect. Check your internet and try again.'],
    server_error: ['حدث خطأ من جهتنا. أعد المحاولة بعد قليل.', 'Something broke on our side. Try again shortly.'],
    invalid: ['بعض الحقول ناقصة أو غير صحيحة. راجعها ثم أعد المحاولة.', 'Some fields are missing or wrong. Check them and try again.'],
    not_found: ['لم نجد هذه الصفحة. ربما تغيّر الرابط.', 'We could not find this. The link may have changed.'],
    payment_declined: ['رُفضت العملية ولم يُخصم شيء. جرّب وسيلة دفع أخرى.', 'The payment was declined and nothing was taken. Try another way to pay.'],
    time_in_past: ['الوقت المختار فات. اختر وقتاً قادماً.', 'That time has passed. Choose a later one.'],
    below_shop_minimum: [`هذا المتجر يبدأ من ${figure(d?.min ?? 0)} ر.س.`, `This shop starts at SAR ${figure(d?.min ?? 0)}.`],
    unknown_shop: ['هذا المتجر لم يعد متاحاً. اختر غيره.', 'That shop is no longer available. Choose another.'],
    wrong_digits: ['الأرقام غير مطابقة. جرّب آخر 4 أرقام من الجوال الذي وصلتك عليه الرسالة.', 'Those digits do not match. Use the phone this message was sent to.'],
    wrong_code: ['الرمز غير صحيح أو انتهت مدته. اطلب رمزاً جديداً.', 'That code is wrong or has expired. Ask for a new one.'],
    wrong_login: ['البريد أو كلمة المرور غير صحيحة.', 'Wrong email or password.'],
    too_many_attempts: ['محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.', 'Too many attempts. Wait a while and try again.'],
    already_claimed: ['اختار المستلم متجره، فلم يعد التعديل ممكناً.', 'The recipient has already chosen a shop, so this can no longer change.'],
    already_returned: ['أُلغيت هذه الهدية وعاد المبلغ لصاحبه.', 'This gift was cancelled and the money went back.'],
    gift_expired: ['انتهت صلاحية هذه الهدية.', 'This gift has expired.'],
    already_sent: ['أُرسلت الهدية قبل قليل.', 'The gift has already been sent.'],
    not_yours: ['هذا الرابط للمشاهدة فقط. سجّل الدخول بالجوال الذي دفعت به.', 'This link is view only. Sign in with the phone you paid with.'],
    split_must_match: ['مجموع المبالغ لا يساوي قيمة الهدية.', 'The parts do not add up to the gift.'],
    pot_closed: ['أُغلقت هذه القطّة.', 'This qattah is closed.'],
    pot_full: ['هذا المبلغ يتجاوز حد القطّة، وهو 5,000 ر.س. جرّب مبلغاً أقل.', 'That would take the qattah past its SAR 5,000 limit. Try a smaller amount.'],
    time_too_far: [`اختر موعداً خلال ${d?.days ?? 365} يوماً.`, `Choose a date within ${d?.days ?? 365} days.`],
    key_reused: ['تغيّر الطلب أثناء الدفع. حدّث الصفحة وأعد المحاولة.', 'The order changed while paying. Reload the page and try again.'],
    payment_undone: ['لم يكتمل الطلب، وسيعود المبلغ كاملاً. أعد المحاولة.', 'The order did not complete and the full amount is on its way back. Try again.'],
    link_locked: ['أوقفنا هذا الرابط بعد محاولات كثيرة. اطلب من المرسل إعادة إرسال الهدية.', 'This link is locked after too many tries. Ask the sender to send the gift again.'],
    number_works: ['لا يتغيّر الرقم إلا إذا تعذّر التوصيل.', 'The number can change only when delivery has failed.'],
    pot_too_small: ['أقل هدية 25 ر.س. انتظر مساهمة أخرى.', 'A gift starts at SAR 25. Wait for another share.'],
    needs_second_person: ['أنت من جهّز هذه الدفعة. يلزم اعتماد شخص آخر.', 'You prepared this list, so someone else must approve it.'],
    low_balance: [`الرصيد ينقصه ${figure(d?.short ?? 0)} ر.س.`, `The balance is short by SAR ${figure(d?.short ?? 0)}.`],
    empty_list: ['القائمة فارغة.', 'The list is empty.'],
    code_not_found: ['الرمز غير صحيح أو ليس لمتجركم.', 'Wrong code, or not for this shop.'],
    card_expired: ['انتهت صلاحية هذه البطاقة.', 'This card has expired.'],
    not_enough_balance: [`الرصيد المتبقي ${figure(d?.balance ?? 0)} ر.س فقط.`, `Only SAR ${figure(d?.balance ?? 0)} is left.`],
    sign_in: ['سجّل الدخول أولاً.', 'Sign in first.'],
    not_allowed: ['حسابك لا يملك هذه الصلاحية.', 'Your account cannot do this.'],
  };
  const m = M[code] ?? M.server_error!;
  return l(m[0], m[1]);
}
