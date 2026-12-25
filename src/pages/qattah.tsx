import { type FormEvent, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { MAX_GIFT, MIN_GIFT, MIN_SHARE, OCCASIONS, type Occasion, type PayMethod, epochToRiyadh, isPlainName, normalisePhone, parseAmount } from '../../shared/rules.ts';
import { DEMO, OCC, api, explain, figure, fullDay, keep, manageHeader, sar, script, useAction, useCatalogue, useLang, useLoad, useOnce } from '../lib.tsx';
import { Note, Rosette, inkFor } from '../note.tsx';
import { Area, Field, Loading, PayChoice, PhoneField, Problem, copy } from '../ui.tsx';

const badText = (s: string) => !s.trim() || !isPlainName(s);
export function NewPot() {
  const { l } = useLang(), { now } = useCatalogue(), [, go] = useLocation();
  const [f, setF] = useState({ title: '', occasion: 'newborn' as Occasion, forName: '', forPhone: '', organiserName: keep.get('payerName') ?? '', organiserPhone: keep.get('payerPhone') ?? '', target: '500', closesAt: `${epochToRiyadh(now + 7 * 86_400_000).slice(0, 10)}T21:00` });
  const [tried, setTried] = useState(false);
  const { busy, problem, act } = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const target = parseAmount(f.target), badTarget = target === null || target < MIN_GIFT || target > MAX_GIFT;
  const bad = badText(f.title) || badText(f.forName) || !normalisePhone(f.forPhone) || badText(f.organiserName) || !normalisePhone(f.organiserPhone) || badTarget;
  const E = (c: boolean, ar: string, en: string) => (tried && c ? l(ar, en) : undefined);
  const phoneMsg = ['رقم جوال سعودي يبدأ بـ 05', 'A Saudi mobile starting 05'] as const;
  const submit = (e: FormEvent) => {
    e.preventDefault(); setTried(true);
    if (bad) return;
    void act(async () => { const p = await api<{ token: string; manageKey: string }>('/pots', { ...f, target }); keep.set(`manage:${p.token}`, p.manageKey); keep.set('payerName', f.organiserName); keep.set('payerPhone', f.organiserPhone); go(`/q/${p.token}`); });
  };
  return (
    <section className="page compose" data-ink={inkFor(target ?? 500_00)}>
      <aside><Note name={f.forName.trim() || l('الاسم هنا', 'Their name')} amount={badTarget ? 500_00 : target} label={l('منا كلنا إلى', 'From all of us to')} foot={f.title || l(OCC[f.occasion].ar, OCC[f.occasion].en)} /></aside>
      <form onSubmit={submit} noValidate>
        <h1>{l('افتح قطّة', 'Open a qattah')}</h1>
        <p className="lede">{l('شارك الرابط، وكل واحد يدفع نصيبه. أنت من يرسلها في النهاية، أو تلغيها ويعود لكل واحد مبلغه.', 'Share the link and everyone pays their own share. You send it at the end, or cancel and everyone gets their money back.')}</p>
        <Field label={l('عنوان القطّة', 'What is it for?')} maxLength={60} dir="auto" placeholder={l('تخرّج سعد', 'Saad’s graduation')} value={f.title} error={E(badText(f.title), 'اكتب عنواناً، بلا روابط', 'Give it a title, without links')} onChange={set('title')} />
        <div className="pair">
          <Field label={l('لمن؟', 'Who is it for?')} maxLength={60} dir="auto" autoComplete="off" value={f.forName} error={E(badText(f.forName), 'اكتب الاسم، بلا روابط', 'Add a name, without links')} onChange={set('forName')} />
          <PhoneField label={l('جواله', 'Their mobile')} autoComplete="off" value={f.forPhone} hint={l('لا يظهر لأحد في القروب.', 'Nobody in the group sees it.')} error={E(!normalisePhone(f.forPhone), ...phoneMsg)} onChange={set('forPhone')} />
        </div>
        <div className="field"><label htmlFor="occ">{l('المناسبة', 'Occasion')}</label><select id="occ" value={f.occasion} onChange={set('occasion')}>{OCCASIONS.map((o) => <option key={o} value={o}>{l(OCC[o].ar, OCC[o].en)}</option>)}</select></div>
        <div className="pair">
          <Field label={l('المبلغ المأمول (ر.س)', 'Target (SAR)')} inputMode="decimal" dir="ltr" value={f.target} hint={l('تقدر ترسلها قبل اكتماله.', 'You can send it before it is reached.')} error={E(badTarget, 'من 25 إلى 5,000', '25 to 5,000')} onChange={set('target')} />
          <Field label={l('تُغلق في', 'Closes')} type="datetime-local" dir="ltr" value={f.closesAt} min={epochToRiyadh(now)} onChange={set('closesAt')} />
        </div>
        <div className="pair">
          <Field label={l('اسمك', 'Your name')} autoComplete="name" maxLength={60} dir="auto" value={f.organiserName} error={E(badText(f.organiserName), 'اكتب اسمك، بلا روابط', 'Add your name, without links')} onChange={set('organiserName')} />
          <PhoneField label={l('جوالك', 'Your mobile')} value={f.organiserPhone} error={E(!normalisePhone(f.organiserPhone), ...phoneMsg)} onChange={set('organiserPhone')} />
        </div>
        <Problem>{tried && bad ? l('راجع الحقول المعلّمة.', 'Check the marked fields.') : problem}</Problem>
        <button className="btn" disabled={busy}>{l('افتح القطّة', 'Open the qattah')}</button>
      </form>
    </section>
  );
}

interface Pot { title: string; occasion: Occasion; forName: string; organiser: string; target: number; collected: number | null; progress: number; closesAt: number; status: 'open' | 'closed' | 'sent' | 'cancelled'; isOrganiser: boolean; track: string | null; shares: { name: string; wish: string; amount: number | null }[] }
export function PotPage({ token }: { token: string }) {
  const { l, lang } = useLang(), [, go] = useLocation();
  const { data: p, error, reload } = useLoad<Pot>(`/pots/${token}`, () => manageHeader(token), 6000);
  const [name, setName] = useState(''), [wish, setWish] = useState(''), [amount, setAmount] = useState('50');
  const [method, setMethod] = useState<PayMethod>('mada'), [decline, setDecline] = useState(false), [message, setMessage] = useState(''), [asking, setAsking] = useState(false);
  const [said, setSaid] = useState(''), [copied, setCopied] = useState('');
  const once = useOnce();
  const pay = useAction(), run = useAction();
  if (error && !p) return <section className="page narrow"><h1>{l('تعذّر فتح القطّة', 'Could not open this qattah')}</h1><p>{explain(error, l)}</p></section>;
  if (!p) return <Loading />;
  const a = parseAmount(amount), low = a === null || a < MIN_SHARE, open = p.status === 'open';
  const link = DEMO ? `${location.href.split('#')[0]}#/q/${token}` : `${location.origin}/q/${token}`;
  const post = (path: string, body: unknown) => api<{ token: string; manageKey: string }>(`/pots/${token}/${path}`, body, manageHeader(token));
  const ended = { open: '', closed: l('أُغلق باب المساهمة.', 'Contributions have closed.'), sent: l(`أُرسلت إلى ${p.forName}.`, `Sent to ${p.forName}.`), cancelled: l('أُلغيت وعاد لكل واحد مبلغه.', 'Cancelled, and everyone was refunded.') }[p.status];
  return (
    <section className="page pot" data-ink={inkFor(p.target)}>
      <div className="pot-top">
      <Note name={p.forName} amount={p.collected} label={l('منا كلنا إلى', 'From all of us to')} foot={p.title} />
      <div className="pot-head">
        <h1 dir="auto" lang={script(p.title)}>{p.title}</h1>
        <p>{p.collected !== null ? l(`جمعنا ${sar(p.collected, l)} من ${figure(p.target)}`, `${sar(p.collected, l)} collected of ${figure(p.target)}`) : p.progress >= 100 ? l(`اكتمل المبلغ المأمول، ${sar(p.target, l)}.`, `The target of ${sar(p.target, l)} is reached.`) : p.progress < 10 ? l(`المبلغ المأمول ${sar(p.target, l)}.`, `The target is ${sar(p.target, l)}.`) : l(`جمعنا أكثر من ${p.progress}٪ من ${sar(p.target, l)}.`, `More than ${p.progress}% of ${sar(p.target, l)} collected.`)}</p>
        <meter min={0} max={100} value={p.progress} aria-label={l('المجموع', 'Collected')} />
        <p>{ended || l(`يجمعها ${p.organiser}. تُغلق ${fullDay(p.closesAt, lang)}.`, `Organised by ${p.organiser}. Closes ${fullDay(p.closesAt, lang)}.`)}</p>
      </div>
      </div>
      <div className="pot-cols">
        <div>
          <h2>{p.shares.length ? l('كتبوا له', 'What people wrote') : l('كن أول من يساهم', 'Be the first')}</h2>
          <ul className="wishes">{p.shares.map((s, i) => <li key={i}><Rosette name={s.name} /><p dir="auto">{s.wish || l('مساهمة', 'Chipped in')}<cite>{s.name}{s.amount !== null && `${l('،', ',')} ${sar(s.amount, l)}`}</cite></p></li>)}</ul>
        </div>
        <div>
          {open && <form onSubmit={(e) => { e.preventDefault(); void pay.act(async () => { const share = { name, wish, amount: a }; await post('shares', { ...share, idem: once.key(share), method, simulateDecline: decline || undefined }); once.done(); setWish(''); setName(''); setSaid(l('وصلت مساهمتك، شكراً.', 'Your share is in. Thank you.')); await reload(); }); }}>
            <h2>{l('حط نصيبك', 'Add your share')}</h2>
            <p role="status" className={said ? 'said said-big' : 'sr'}>{said}</p>
            <div className="pair">
              <Field label={l('اسمك', 'Your name')} required maxLength={60} dir="auto" value={name} onChange={(e) => setName(e.target.value)} />
              <Field label={l('المبلغ (ر.س)', 'Amount (SAR)')} inputMode="decimal" dir="ltr" value={amount} hint={l('لا يراه إلا المنظّم.', 'Only the organiser sees it.')} error={low ? l('أقل مساهمة 10 ر.س', 'The minimum is SAR 10') : undefined} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <Area label={l('أمنيتك', 'Your wish')} max={200} rows={2} value={wish} onChange={setWish} placeholder={l(OCC[p.occasion].wordsAr, OCC[p.occasion].wordsEn)} />
            <PayChoice value={method} onChange={setMethod} decline={decline} onDecline={setDecline} />
            <p className="aside-note">{l('تجمع القطّة في هدية واحدة صالحة سنتين من يوم إرسالها. ما لم يُصرف قبلها ينتهي.', 'Everyone’s shares become one gift, good for two years from the day it is sent. Anything unspent by then expires.')}</p>
            <Problem>{pay.problem}</Problem>
            <button className="btn" disabled={pay.busy || low || badText(name)}>{l(`ادفع ${low ? '' : sar(a!, l)}`, `Pay ${low ? '' : sar(a!, l)}`)}</button>
          </form>}
          {p.isOrganiser && (p.status === 'open' || p.status === 'closed') && <div className="organiser">
            <h2>{l('أنت المنظّم', 'You are the organiser')}</h2>
            <button type="button" className="btn btn-quiet" onClick={async () => setCopied(await copy(link) ? l('نُسخ الرابط. الصقه في القروب.', 'Link copied. Paste it in the group.') : link)}>{l('انسخ رابط القروب', 'Copy the group link')}</button>
            <p role="status" className={copied ? 'said' : 'sr'}>{copied}</p>
            <Area label={l('كلمة مع الهدية', 'A message with the gift')} max={400} rows={2} value={message} onChange={setMessage} />
            <Problem>{run.problem}</Problem>
            <button type="button" className="btn" disabled={run.busy || (p.collected ?? 0) < MIN_GIFT} onClick={() => run.act(async () => { const o = await post('send', { message: message || l(OCC[p.occasion].wordsAr, OCC[p.occasion].wordsEn), lang }); keep.set(`manage:${o.token}`, o.manageKey); go(`/t/${o.token}`); })}>{l(`أرسل ${sar(p.collected ?? 0, l)} إلى ${p.forName}`, `Send ${sar(p.collected ?? 0, l)} to ${p.forName}`)}</button>
            {asking ? <div className="confirm"><p>{l('يعود لكل مساهم مبلغه كاملاً وتُغلق القطّة.', 'Everyone gets their full share back and the qattah closes.')}</p><button type="button" className="btn btn-stop" disabled={run.busy} onClick={() => run.act(async () => { await post('cancel', {}); await reload(); })}>{l('ألغِ وأعد المبالغ', 'Cancel and refund everyone')}</button></div>
              : <button type="button" className="link" onClick={() => setAsking(true)}>{l('إلغاء القطّة', 'Cancel this qattah')}</button>}
          </div>}
          {p.track && <Link className="btn" href={`/t/${p.track}`}>{l('تابع الهدية', 'Follow the gift')}</Link>}
        </div>
      </div>
    </section>
  );
}
