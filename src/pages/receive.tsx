import { type FormEvent, useState } from 'react';
import { MAX_SHOPS_PER_GIFT, type Occasion, latinDigits, parseAmount } from '../../shared/rules.ts';
import { CAT, OCC, api, explain, figure, keep, longDay, sar, useAction, useCatalogue, useLang, useLoad } from '../lib.tsx';
import { Band, Note, Rosette, inkFor } from '../note.tsx';
import { Area, Icon, Loading, Problem, Qr, copy } from '../ui.tsx';

interface Card { id: string; merchantId: string; amount: number; balance: number; code: string; expired: boolean; expiresAt: number }
interface Opened { amount: number; message: string; merchantId: string | null; claimed: boolean; thanks: string | null; sentAt: number; expiresAt: number; wishes: { name: string; wish: string }[]; cards: Card[] }
interface R { sender: string; name: string; occasion: Occasion; group: boolean; returned: boolean; expired: boolean; gift: Opened | null }

export function Receive({ token }: { token: string }) {
  const { l, lang } = useLang();
  const headers = () => { const k = keep.get(`view:${token}`); return (k ? { 'x-view-key': k } : {}) as Record<string, string>; };
  const { data, error, reload } = useLoad<R>(`/g/${token}`, headers);
  const [digits, setDigits] = useState('');
  const { busy, problem, act } = useAction();
  if (error) return <section className="page narrow"><h1>{l('هذا الرابط لم يعد يعمل', 'This link no longer works')}</h1><p>{error.code === 'not_found' ? l('ربما صحّح المرسل الرقم فتغيّر الرابط. اطلب منه إعادة الإرسال.', 'The sender may have corrected the number, which changes the link. Ask them to send it again.') : explain(error, l)}</p></section>;
  if (!data) return <Loading />;
  const from = data.group ? l(`${data.sender} والقروب`, `${data.sender} and friends`) : data.sender;
  if (data.returned) return <section className="page narrow"><h1>{l('لم تعد هذه الهدية متاحة', 'This gift is no longer available')}</h1><p>{l(`عاد المبلغ إلى ${data.sender}.`, `The money went back to ${data.sender}.`)}</p></section>;

  if (data.expired) return <section className="page narrow"><h1>{l('انتهت صلاحية هذه الهدية', 'This gift has expired')}</h1><p>{l(`أرسلها لك ${data.sender} وانتهت مدتها قبل اختيار متجر.`, `${data.sender} sent it to you, and its date passed before a shop was chosen.`)}</p></section>;

  if (!data.gift) return (
    <section className="sealed" data-ink="yellow">
      <Rosette name={data.name} className="hero-rosette" />
      <h1>{l(`${data.name}، وصلتك هدية من ${from}`, `${data.name}, ${from} sent you a gift`)}</h1>
      <Note name={data.name} amount={null} sealed foot={l(OCC[data.occasion].ar, OCC[data.occasion].en)} />
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void act(async () => { const r = await api<{ viewKey: string }>(`/g/${token}/open`, { last4: digits }); keep.set(`view:${token}`, r.viewKey); await reload(); }); }}>
        <label htmlFor="last4">{l('آخر 4 أرقام من جوالك', 'Last 4 digits of your mobile')}</label>
        <div><input id="last4" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={4} value={digits} onChange={(e) => setDigits(latinDigits(e.target.value).replace(/\D/g, ''))} /><button className="btn btn-go" disabled={busy || digits.length < 4}>{l('افتح الهدية', 'Open the gift')}</button></div>
        <Problem>{problem}</Problem>
        <p>{l('نتأكد فقط أنها وصلت للشخص الصحيح. لن نطلب بطاقتك ولا حسابك البنكي أبداً.', 'Only to be sure it reached the right person. We will never ask for your card or bank account.')}</p>
      </form>
    </section>
  );
  const g = data.gift;
  return (
    <section className="page opened" data-ink={inkFor(g.amount)}>
      <Note name={data.name} amount={g.amount} foot={l(OCC[data.occasion].ar, OCC[data.occasion].en)} className="note-reveal" />
      <div className="letter"><p dir="auto">{g.message}</p><cite>{from}</cite></div>
      {g.wishes.length > 0 && <ul className="wishes">{g.wishes.map((w, i) => <li key={i}><Rosette name={w.name} /><p dir="auto">{w.wish || l('مبروك!', 'Congratulations!')}<cite>{w.name}</cite></p></li>)}</ul>}
      {g.claimed ? <Cards cards={g.cards} /> : <Pick g={g} sender={data.sender} onDone={reload} headers={headers} token={token} />}
      {g.claimed && <Thanks token={token} headers={headers} sent={g.thanks} sender={data.sender} reload={reload} />}
      {!g.claimed && <p className="aside-note">{l(`اصرفها قبل ${longDay(g.expiresAt, lang)}. ما بقي بعد هذا التاريخ ينتهي.`, `Spend it before ${longDay(g.expiresAt, lang)}. Anything left after that expires.`)}</p>}
    </section>
  );
}

function Pick({ g, sender, onDone, headers, token }: { g: Opened; sender: string; onDone: () => Promise<void>; headers: () => Record<string, string>; token: string }) {
  const { l } = useLang(), { shops } = useCatalogue();
  const [parts, setParts] = useState<{ id: string; text: string }[]>(g.merchantId ? [{ id: g.merchantId, text: String(g.amount / 100) }] : []);
  const { busy, problem, act } = useAction();
  const even = (ids: string[]) => { const each = Math.floor(g.amount / 100 / (ids.length || 1)) * 100; return ids.map((id, i) => ({ id, text: String((i === 0 ? g.amount - each * (ids.length - 1) : each) / 100) })); };
  const toggle = (id: string) => setParts((p) => even(p.some((x) => x.id === id) ? p.filter((x) => x.id !== id).map((x) => x.id) : [...p.map((x) => x.id), id]));
  const type = (i: number, text: string) => setParts((p) => {
    const next = p.map((x, j) => (j === i ? { ...x, text } : x)), a = parseAmount(text);
    // With two shops the other one takes the rest.
    if (p.length === 2 && a !== null && a <= g.amount) next[1 - i] = { ...next[1 - i]!, text: String((g.amount - a) / 100) };
    return next;
  });
  const sum = parts.reduce((s, p) => s + (parseAmount(p.text) ?? 0), 0), left = g.amount - sum;
  const low = parts.map((p) => shops.find((s) => s.id === p.id)!).find((s, i) => s && (parseAmount(parts[i]!.text) ?? 0) < s.min);
  const full = parts.length >= MAX_SHOPS_PER_GIFT;
  return (
    <>
      <h1 className="step">{l('أين تحب تصرفها؟', 'Where would you like to spend it?')}</h1>
      <p>{g.merchantId ? l(`اقترح ${sender} متجراً، وتقدر تغيّره. اختر حتى ثلاثة.`, `${sender} suggested a shop, and you can change it. Choose up to three.`) : l('اختر متجراً، أو وزّعها على ثلاثة.', 'Choose one shop, or divide it between up to three.')}</p>
      <ul className="pick">
        {shops.map((s) => { const on = parts.some((p) => p.id === s.id), no = !on && (full || s.min > g.amount); return (
          <li key={s.id}><label data-off={no || undefined}><input type="checkbox" checked={on} disabled={no} onChange={() => toggle(s.id)} /><span><b>{l(s.ar, s.en)}</b><small>{l(s.aboutAr, s.aboutEn)}</small></span><em>{s.min > g.amount ? l(`من ${figure(s.min)} ر.س`, `from SAR ${figure(s.min)}`) : l(...CAT[s.category]!)}</em></label></li>); })}
      </ul>
      {parts.length > 0 && (
        <form className="split" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api(`/g/${token}/claim`, { parts: parts.map((p) => ({ merchantId: p.id, amount: parseAmount(p.text) ?? 0 })) }, headers()); await onDone(); scrollTo({ top: 0, behavior: 'smooth' }); }); }}>
          {parts.map((p, i) => { const s = shops.find((x) => x.id === p.id); return <div key={p.id}><label htmlFor={`p${p.id}`}>{s && l(s.ar, s.en)}</label><input id={`p${p.id}`} inputMode="decimal" dir="ltr" value={p.text} readOnly={parts.length === 1} onChange={(e) => type(i, e.target.value)} /><span>{l('ر.س', 'SAR')}</span></div>; })}
          <p role="status" data-bad={left !== 0 || low ? '' : undefined}>{left > 0 ? l(`باقي ${sar(left, l)} لم توزّعه.`, `${sar(left, l)} left to place.`) : left < 0 ? l(`زاد التوزيع بمقدار ${sar(-left, l)}.`, `${sar(-left, l)} too much.`) : low ? l(`${low.ar} يبدأ من ${figure(low.min)} ر.س.`, `${low.en} starts at SAR ${figure(low.min)}.`) : l(`وزّعت ${sar(g.amount, l)} كاملة. لا يمكن التغيير بعد التأكيد.`, `All ${sar(g.amount, l)} placed. This cannot change once confirmed.`)}</p>
          <Problem>{problem}</Problem>
          <button className="btn" disabled={busy || left !== 0 || !!low}>{l('أكّد وأظهر الرموز', 'Confirm and show my codes')}</button>
        </form>
      )}
    </>
  );
}

function Cards({ cards }: { cards: Card[] }) {
  const { l, lang } = useLang(), { shops } = useCatalogue();
  const [copied, setCopied] = useState('');
  return (
    <>
      <h1 className="step">{l('رموزك جاهزة', 'Your codes are ready')}</h1>
      <p>{l('أظهر الرمز عند الدفع. الصفحة تبقى هنا، ارجع لها متى شئت.', 'Show the code when you pay. This page stays here, so come back any time.')}</p>
      <ul className="cards">{cards.map((c) => { const s = shops.find((x) => x.id === c.merchantId); return (
        <li key={c.id} data-ink={inkFor(c.amount)}>
          <Band /><Rosette name={s ? l(s.ar, s.en) : ''} />
          <Qr text={c.code} label={l(`رمز QR لمتجر ${s?.ar ?? ''}`, `QR code for ${s?.en ?? ''}`)} />
          <div><h2>{s && l(s.ar, s.en)}</h2>
            <p className="code" dir="ltr">{c.code.replace(/(\d{4})(?=\d)/g, '$1 ')}</p>
            <p>{l('المتبقي', 'Balance')} <b>{sar(c.balance, l)}</b>{c.balance !== c.amount && l(` من ${figure(c.amount)}`, ` of ${figure(c.amount)}`)}<br />{c.expired ? l('انتهى في', 'Expired on') : l('صالح حتى', 'Valid until')} {longDay(c.expiresAt, lang)}</p>
            <button type="button" className="btn btn-quiet" onClick={async () => setCopied(await copy(c.code) ? c.id : '')}>{copied === c.id ? <><Icon name="check" />{l('نُسخ', 'Copied')}</> : l('انسخ الرمز', 'Copy the code')}</button>
          </div>
        </li>); })}</ul>
    </>
  );
}
function Thanks({ token, headers, sent, sender, reload }: { token: string; headers: () => Record<string, string>; sent: string | null; sender: string; reload: () => Promise<void> }) {
  const { l } = useLang();
  const [text, setText] = useState('');
  const { busy, problem, act } = useAction();
  if (sent) return <div className="letter"><p dir="auto">{sent}</p><cite>{l(`وصل شكرك إلى ${sender}`, `Your thanks reached ${sender}`)}</cite></div>;
  return (
    <form className="thanks" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api(`/g/${token}/thanks`, { text }, headers()); await reload(); }); }}>
      <Area label={l(`قل شكراً لـ${sender}`, `Say thank you to ${sender}`)} max={280} rows={2} value={text} onChange={setText} placeholder={l('الله يسعدك، فرحتني.', 'You made my day.')} />
      <Problem>{problem}</Problem><button className="btn btn-quiet" disabled={busy || !text.trim()}>{l('أرسل الشكر', 'Send thanks')}</button>
    </form>
  );
}
