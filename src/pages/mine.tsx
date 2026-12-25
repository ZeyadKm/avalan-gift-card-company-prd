import { useState } from 'react';
import { Link } from 'wouter';
import type { GiftStatus, Occasion } from '../../shared/rules.ts';
import { latinDigits, localPhone } from '../../shared/rules.ts';
import { api, day, sar, useAction, useCatalogue, useLang, useLoad } from '../lib.tsx';
import { Field, Loading, PhoneField, Problem } from '../ui.tsx';

export const STATUS: Record<GiftStatus, [string, string]> = { scheduled: ['مجدولة', 'Scheduled'], sent: ['انطلقت', 'Sent'], delivered: ['وصلت', 'Delivered'], failed: ['تعثّرت', 'Not delivered'], opened: ['فُتحت', 'Opened'], claimed: ['استُلمت', 'Claimed'], returned: ['أُعيدت', 'Returned'], expired: ['انتهت', 'Expired'] };
interface M { phone: string; orders: { token: string; total: number; at: number; kind: string; gifts: { name: string; status: GiftStatus; occasion: Occasion }[] }[]; pots: { token: string; title: string; status: string }[] }

export function Mine() {
  const { l, lang } = useLang(), { sandbox } = useCatalogue();
  const { data, error, reload } = useLoad<M>('/mine');
  const [phone, setPhone] = useState(''), [code, setCode] = useState(''), [asked, setAsked] = useState(false);
  const { busy, problem, act } = useAction();
  if (!data && !error) return <Loading />;
  if (!data) return (
    <section className="page narrow"><h1>{l('هداياي', 'My gifts')}</h1>
      {!asked ? <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('/otp', { phone }); setAsked(true); }); }}>
        <p>{l('أدخل الجوال الذي دفعت به لترى هداياك وتعدّلها.', 'Enter the mobile you paid with to see and change your gifts.')}</p>
        <PhoneField label={l('جوالك', 'Your mobile')} required value={phone} onChange={(e) => setPhone(e.target.value)} /><Problem>{problem}</Problem><button className="btn" disabled={busy}>{l('أرسل الرمز', 'Send me a code')}</button>
      </form> : <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('/otp/verify', { phone, code }); await reload(); }); }}>
        <p>{l('أرسلنا رمزاً من 6 أرقام في رسالة نصية. صالح 5 دقائق.', 'We sent a 6-digit code by SMS. It lasts 5 minutes.')} {sandbox && <Link href="/sandbox">{l('شاهده في الرسائل التجريبية', 'See it in the sandbox messages')}</Link>}</p>
        <Field label={l('الرمز', 'Code')} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} autoFocus value={code} onChange={(e) => setCode(latinDigits(e.target.value))} /><Problem>{problem}</Problem>
        <button className="btn" disabled={busy || code.length < 6}>{l('ادخل', 'Sign in')}</button> <button type="button" className="link" onClick={() => setAsked(false)}>{l('غيّر الرقم', 'Change number')}</button>
      </form>}
    </section>
  );
  return (
    <section className="page"><div className="bar"><h1>{l('هداياي', 'My gifts')}</h1><button type="button" className="link" onClick={() => act(async () => { await api('/logout', {}); location.reload(); })}>{l('خروج', 'Sign out')} <bdi dir="ltr">{localPhone(data.phone)}</bdi></button></div>
      {data.orders.length === 0 && data.pots.length === 0 && <><p>{l('لم ترسل شيئاً من هذا الرقم بعد.', 'Nothing sent from this number yet.')}</p><Link className="btn" href="/send">{l('أرسل أول هدية', 'Send your first gift')}</Link></>}
      <ul className="rows">{data.orders.map((o) => <li key={o.token}><Link href={`/t/${o.token}`}><b>{o.gifts.slice(0, 3).map((g) => g.name).join(l('، ', ', '))}{o.gifts.length > 3 && ` +${o.gifts.length - 3}`}</b><span>{day(o.at, lang)}</span><span>{o.gifts.length === 1 ? l(...STATUS[o.gifts[0]!.status]) : l(`استُلم ${o.gifts.filter((g) => g.status === 'claimed').length} من ${o.gifts.length}`, `${o.gifts.filter((g) => g.status === 'claimed').length} of ${o.gifts.length} claimed`)}</span><b className="money">{sar(o.total, l)}</b></Link></li>)}</ul>
      {data.pots.length > 0 && <><h2>{l('قطّات نظّمتها', 'Qattahs you organised')}</h2><ul className="rows">{data.pots.map((p) => <li key={p.token}><Link href={`/q/${p.token}`}><b>{p.title}</b><span>{{ open: l('مفتوحة', 'Open'), sent: l('أُرسلت', 'Sent'), cancelled: l('أُلغيت', 'Cancelled') }[p.status]}</span></Link></li>)}</ul></>}
    </section>
  );
}
