import { type FormEvent, useEffect, useState } from 'react';
import { Link } from 'wouter';
import { type GiftStatus, OCCASIONS, type Occasion, epochToRiyadh } from '../../shared/rules.ts';
import { DEMO, OCC, api, fullDay, giftCount, longDay, moment, people, sar, script, useAction, useCatalogue, useLang, useLoad } from '../lib.tsx';
import { Area, Field, PhoneField, Problem } from '../ui.tsx';
import { STATUS } from './mine.tsx';
import { Gate, SignOut } from './staff.tsx';

type BatchStatus = 'pending' | 'approved' | 'rejected';
const BATCH: Record<BatchStatus, [string, string]> = { pending: ['بانتظار الاعتماد', 'Waiting for approval'], approved: ['اعتُمدت', 'Approved'], rejected: ['رُفضت', 'Rejected'] };
interface Overview { org: { ar: string; en: string }; balance: number; batches: { id: string; title: string; status: BatchStatus; people: number; total: number; sendAt: number; maker: { ar: string; en: string }; mine: boolean; progress: Partial<Record<GiftStatus, number>> }[] }
interface Me { staff: { role: string } | null }

export function Biz() {
  const { l } = useLang(), { sandbox } = useCatalogue();
  const { data, error, reload } = useLoad<Overview>('/biz', undefined, 8000);
  const me = useLoad<Me>('/me').data;
  const [making, setMaking] = useState(false);
  const { busy, problem, act } = useAction();
  if (!data) return <Gate error={error} />;
  const approver = me?.staff?.role === 'approver';
  return (
    <section className="page" data-ink="purple">
      <div className="bar"><h1>{l(data.org.ar, data.org.en)}</h1><SignOut /></div>
      <div className="balance"><p>{l('الرصيد', 'Balance')} <b>{sar(data.balance, l)}</b></p>
        <div className="actions">{!making && <button type="button" className="btn" onClick={() => setMaking(true)}>{l('قائمة جديدة', 'New list')}</button>}{approver && sandbox && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act(async () => { await api('/sandbox/topup', { amount: 10_000_00 }); await reload(); })}>{l('أضف 10,000 (تجريبي)', 'Add 10,000 (sandbox)')}</button>}</div></div>
      <Problem>{problem}</Problem>
      {making && <NewBatch onClose={() => setMaking(false)} onDone={async () => { setMaking(false); await reload(); }} />}
      <h2>{l('القوائم', 'Lists')}</h2>
      {data.batches.length === 0 ? <p>{l('لا قوائم بعد.', 'No lists yet.')}</p> : <ul className="rows">{data.batches.map((b) => (
        <li key={b.id}><Link href={`/business/${b.id}`}><b>{b.title}</b><span>{`${people(b.people, l)}${l(`، جهّزها ${b.maker.ar}`, `, prepared by ${b.maker.en}`)}`}</span><span data-status={b.progress.failed ? 'failed' : b.status}>{b.status === 'approved' ? b.progress.failed ? l(`تعذّر توصيل ${b.progress.failed}`, `${b.progress.failed} not delivered`) : l(`استُلم ${b.progress.claimed ?? 0} من ${b.people}`, `${b.progress.claimed ?? 0} of ${b.people} claimed`) : l(...BATCH[b.status])}</span><b className="money">{sar(b.total, l)}</b></Link></li>))}</ul>}
    </section>
  );
}

interface Check { count: number; errors: { line: number; field: 'name' | 'phone' | 'amount' | 'duplicate'; value: string }[]; face: number }
function NewBatch({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const { l } = useLang(), { now } = useCatalogue();
  const [title, setTitle] = useState(''), [occasion, setOccasion] = useState<Occasion>('thanks'), [message, setMessage] = useState(''), [csv, setCsv] = useState(''), [later, setLater] = useState(''), [check, setCheck] = useState<Check | null>(null);
  const { busy, problem, act } = useAction();
  useEffect(() => {
    if (!csv.trim()) { setCheck(null); return; }
    let live = true;
    const t = setTimeout(() => { api<Check>('/biz/check', { csv }).then((c) => { if (live) setCheck(c); }, () => {}); }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [csv]);
  const why = { name: l('الاسم ناقص أو فيه رابط', 'name is missing or contains a link'), phone: l('الجوال غير صحيح', 'mobile is not valid'), amount: l('المبلغ خارج 25 إلى 5,000', 'amount is not between 25 and 5,000'), duplicate: l('مكرر مع الصف', 'repeats row') };
  const submit = (e: FormEvent) => { e.preventDefault(); void act(async () => { await api('/biz/batches', { title, occasion, message: message || l(OCC[occasion].wordsAr, OCC[occasion].wordsEn), csv, sendAt: later || null }); await onDone(); }); };
  return (
    <form className="panel" onSubmit={submit}>
      <div className="bar"><h2>{l('قائمة جديدة', 'New list')}</h2><button type="button" className="link" onClick={onClose}>{l('إغلاق', 'Close')}</button></div>
      <div className="pair"><Field label={l('اسم القائمة', 'List name')} required maxLength={60} dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="field"><label htmlFor="bocc">{l('المناسبة', 'Occasion')}</label><select id="bocc" value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion)}>{OCCASIONS.map((o) => <option key={o} value={o}>{l(OCC[o].ar, OCC[o].en)}</option>)}</select></div></div>
      <Area label={l('الأسماء: الاسم، الجوال، المبلغ', 'People: name, mobile, amount')} rows={6} max={400_000} value={csv} onChange={setCsv} placeholder={'سارة,0501234567,250\nماجد,0507654321,300'} />
      <p className="row"><label className="btn btn-quiet file">{l('اختر ملف CSV', 'Choose a CSV file')}<input type="file" accept=".csv,.txt,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); e.target.value = ''; }} /></label><button type="button" className="link" onClick={() => setCsv('الاسم,الجوال,المبلغ\nسارة المطيري,0501234567,250\nماجد الغامدي,05012,300\nهيا السبيعي,0507654321,10')}>{l('جرّب بقائمة فيها أخطاء', 'Try a list with mistakes')}</button></p>
      {check && (check.errors.length ? <div className="problem" role="alert"><b>{l(`صحّح ${check.errors.length} قبل الإرسال`, `Fix ${check.errors.length} before sending`)}</b><ul>{check.errors.slice(0, 12).map((e, i) => <li key={i}>{l(`الصف ${e.line}: `, `Row ${e.line}: `)}{why[e.field]} {e.value && <>(<bdi>{e.value}</bdi>)</>}</li>)}</ul></div>
        : <table><tbody><tr className="sum"><th scope="row">{giftCount(check.count, l)}{l('، بلا رسوم', ', no fees')}</th><td>{sar(check.face, l)}</td></tr></tbody></table>)}
      <Area label={l('الرسالة', 'Message')} max={400} rows={2} value={message} onChange={setMessage} placeholder={l(OCC[occasion].wordsAr, OCC[occasion].wordsEn)} />
      <Field label={l('موعد الإرسال (اختياري)', 'Send at (optional)')} hint={l('فارغ يعني فور الاعتماد.', 'Leave empty to send on approval.')} type="datetime-local" dir="ltr" min={epochToRiyadh(now)} value={later} onChange={(e) => setLater(e.target.value)} />
      <Problem>{problem}</Problem>
      <button className="btn" disabled={busy || !check || check.errors.length > 0 || !check.count || !title.trim()}>{l('أرسل للاعتماد', 'Send for approval')}</button>
    </form>
  );
}

interface Detail { id: string; title: string; occasion: Occasion; message: string; status: BatchStatus; sendAt: number; face: number; expiresAt: number; mine: boolean; people: { id: string | null; name: string; last4: string; amount: number; status: GiftStatus | null }[]; receipt: { no: string; at: number; buyer: { ar: string; en: string } } | null }
function Person({ p, batch, approver, reload }: { p: Detail['people'][number]; batch: string; approver: boolean; reload: () => Promise<void> }) {
  const { l } = useLang(), { busy, problem, act } = useAction();
  const [open, setOpen] = useState(false), [phone, setPhone] = useState('');
  const send = (body: { action: string; phone?: string }) => act(async () => { await api(`/biz/batches/${batch}/gifts/${p.id}`, body); setOpen(false); await reload(); });
  const live = approver && p.id && !['claimed', 'returned', 'expired'].includes(p.status!);
  return (
    <>
      <tr data-status={p.status ?? undefined}><th scope="row">{p.name}{p.status && <small className="under">{l(...STATUS[p.status])}</small>}</th><td dir="ltr">•••• {p.last4}</td><td>{sar(p.amount, l)}</td>{p.status && <td className="wide">{l(...STATUS[p.status])}</td>}
        {p.id && <td>{live && <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{p.status === 'failed' ? l('أصلح', 'Fix') : l('خيارات', 'Options')}<span className="sr"> {p.name}</span></button>}</td>}</tr>
      {open && live && <tr><td colSpan={5} className="fix">
        {p.status === 'failed' && <form className="inline" onSubmit={(e) => { e.preventDefault(); void send({ action: 'number', phone }); }}><PhoneField label={l('الرقم الصحيح', 'The right number')} required value={phone} onChange={(e) => setPhone(e.target.value)} /><button className="btn" disabled={busy}>{l('حدّث وأرسل', 'Update and send')}</button></form>}
        <div className="actions">{p.status !== 'scheduled' && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => send({ action: 'resend' })}>{l('أعد الإرسال', 'Send again')}</button>}<button type="button" className="btn btn-quiet" disabled={busy} onClick={() => send({ action: 'cancel' })}>{l(`استرجع ${sar(p.amount, l)} إلى الرصيد`, `Return ${sar(p.amount, l)} to the balance`)}</button></div>
        <Problem>{problem}</Problem></td></tr>}
    </>
  );
}
export function BizBatch({ id }: { id: string }) {
  const { l, lang } = useLang();
  const { data: b, error, reload } = useLoad<Detail>(`/biz/batches/${id}`, undefined, 6000);
  const me = useLoad<Me>('/me').data;
  const { busy, problem, act } = useAction();
  if (!b) return <Gate error={error} />;
  const decide = (approve: boolean) => act(async () => { await api(`/biz/batches/${id}/decide`, { approve }); await reload(); });
  const approver = me?.staff?.role === 'approver', v = b.receipt, failed = b.people.filter((p) => p.status === 'failed').length;
  return (
    <section className="page" data-ink="purple">
      <p><Link href="/business">{l('كل القوائم', 'All lists')}</Link></p>
      <h1 dir="auto" lang={script(b.title)}>{b.title}</h1>
      <p className="lede">{l(...BATCH[b.status])}. {`${people(b.people.length, l)}${l('،', ',')} ${fullDay(b.sendAt, lang)}.`}</p>
      {b.status === 'pending' && <div className="panel"><table><tbody><tr className="sum"><th scope="row">{l('يُخصم من الرصيد، بلا رسوم', 'Taken from the balance, no fees')}</th><td>{sar(b.face, l)}</td></tr><tr><th scope="row">{l('صالحة حتى', 'Good until')}</th><td>{longDay(b.expiresAt, lang)}</td></tr></tbody></table>
        <Problem>{problem}</Problem>
        {approver && !b.mine ? <div className="actions"><button type="button" className="btn" disabled={busy} onClick={() => decide(true)}>{l('اعتمد وأرسل', 'Approve and send')}</button><button type="button" className="btn btn-quiet" disabled={busy} onClick={() => decide(false)}>{l('ارفض', 'Reject')}</button></div>
          : <p>{b.mine ? l('أنت من جهّزها، فيلزم أن يعتمدها شخص آخر.', 'You prepared this, so someone else must approve it.') : l('تنتظر صاحب صلاحية الاعتماد.', 'Waiting for someone who can approve.')}</p>}</div>}
      <h2>{l('الأشخاص', 'People')}</h2>
      {failed > 0 && <p className="alert">{approver ? l(`تعذّر توصيل ${failed}. صحّح الرقم أدناه أو استرجع المبلغ.`, `${failed} could not be delivered. Correct the number below or take the money back.`) : l(`تعذّر توصيل ${failed}. يصحّحها صاحب صلاحية الاعتماد.`, `${failed} could not be delivered. Someone who can approve must fix them.`)}</p>}
      <div className="scroll"><table><tbody>{b.people.map((p, i) => <Person key={p.id ?? i} p={p} batch={id} approver={approver} reload={reload} />)}</tbody></table></div>
      {v && <article className="receipt">
        <header><h2>{l('إيصال', 'Receipt')}</h2><p>{v.no}<br />{moment(v.at, lang)}</p></header>
        <p>{l('أفالان إلى', 'Avalan to')} <b>{l(v.buyer.ar, v.buyer.en)}</b></p>
        <table><tbody><tr><th scope="row">{giftCount(b.people.length, l)}</th><td>{sar(b.face, l)}</td></tr><tr><th scope="row">{l('الرسوم', 'Fees')}</th><td>{sar(0, l)}</td></tr><tr className="sum"><th scope="row">{l('المدفوع', 'Paid')}</th><td>{sar(b.face, l)}</td></tr></tbody></table>
        <p className="aside-note">{l(`صالحة حتى ${longDay(b.expiresAt, lang)}. ما لم يُصرف قبلها ينتهي.`, `Good until ${longDay(b.expiresAt, lang)}. Anything unspent by then expires.`)}</p>
        {!DEMO && <button type="button" className="btn btn-quiet" onClick={() => print()}>{l('اطبع', 'Print')}</button>}
      </article>}
    </section>
  );
}
