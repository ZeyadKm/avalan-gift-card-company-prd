import { useState } from 'react';
import { Link } from 'wouter';
import { type GiftStatus, type Occasion, epochToRiyadh, localPhone } from '../../shared/rules.ts';
import { OCC, api, explain, giftCount, longDay, manageHeader, moment, sar, script, stamp, useAction, useCatalogue, useLang, useLoad } from '../lib.tsx';
import { CustodyLine, Note, inkFor } from '../note.tsx';
import { Field, Loading, PhoneField, Problem } from '../ui.tsx';

interface G { id: string; name: string; phone: string | null; last4: string | null; amount: number; merchantId: string | null; occasion: Occasion; message: string; status: GiftStatus; sendAt: number; expiresAt: number; thanks: string | null; events: { type: string; detail: string | null; at: number }[] }
interface T { kind: string; payerName: string; total: number; createdAt: number; canManage: boolean; gifts: G[] }

export function Track({ token }: { token: string }) {
  const { l } = useLang();
  const { data, error, reload } = useLoad<T>(`/orders/${token}`, () => manageHeader(token), 5000);
  if (error && !data) return <section className="page narrow"><h1>{l('تعذّر فتح الصفحة', 'Could not open this')}</h1><p>{explain(error, l)}</p></section>;
  if (!data) return <Loading />;
  const done = data.gifts.filter((g) => g.status === 'claimed').length;
  return (
    <section className="page track" data-ink={inkFor(data.gifts[0]!.amount)}>
      <h1>{data.gifts.length === 1 ? l(`هديتك إلى ${data.gifts[0]!.name}`, `Your gift to ${data.gifts[0]!.name}`) : `${giftCount(data.gifts.length, l)} ${l('في الطريق', 'on their way')}`}</h1>
      <p className="lede">{l(`دفعت ${sar(data.total, l)}.`, `You paid ${sar(data.total, l)}.`)} {data.gifts.length > 1 && l(`استُلم ${done} من ${data.gifts.length}. `, `${done} of ${data.gifts.length} claimed. `)}{data.canManage ? l('الصفحة تتحدث من نفسها.', 'This page updates itself.') : <>{l('هذا الرابط للمشاهدة فقط.', 'This link is view only.')} <Link href="/mine">{l('سجّل الدخول للتعديل', 'Sign in to make changes')}</Link></>}</p>
      {data.gifts.map((g) => <Gift key={g.id} g={g} token={token} canManage={data.canManage} reload={reload} />)}
    </section>
  );
}

function Gift({ g, token, canManage, reload }: { g: G; token: string; canManage: boolean; reload: () => Promise<void> }) {
  const { l, lang } = useLang(), { now, sandbox } = useCatalogue();
  const [open, setOpen] = useState<'' | 'number' | 'time' | 'cancel'>('');
  const [phone, setPhone] = useState('');
  const [time, setTime] = useState(epochToRiyadh(g.sendAt));
  const [said, setSaid] = useState('');
  const { busy, problem, act } = useAction();
  const call = (path: string, body: unknown, ok: string) => act(async () => { await api(`/orders/${token}/gifts/${g.id}/${path}`, body, manageHeader(token)); setOpen(''); setSaid(ok); await reload(); });
  const last = (type: string) => { const e = g.events.findLast((x) => x.type === type); return e ? stamp(e.at, lang) : undefined; };
  const reached: Record<GiftStatus, number> = { scheduled: -1, failed: 0, sent: 0, delivered: 1, opened: 2, claimed: 3, returned: -1, expired: -1 };
  const live = !['claimed', 'returned', 'expired'].includes(g.status);
  const sms = g.events.findLast((e) => e.type === 'delivered')?.detail === 'sms';
  const line: Record<GiftStatus, string> = {
    scheduled: l(`تنطلق ${moment(g.sendAt, lang)} بتوقيت الرياض.`, `Leaves ${moment(g.sendAt, lang)}, Riyadh time.`),
    sent: l('انطلقت، وننتظر تأكيد الوصول.', 'Sent. Waiting for confirmation that it arrived.'),
    delivered: sms ? l('لم يصل واتساب، فأوصلناها برسالة نصية.', 'WhatsApp did not reach them, so we delivered it by SMS.') : l('وصلت على واتساب ولم تُفتح بعد.', 'Delivered on WhatsApp, not opened yet.'),
    failed: l('لم نتمكن من توصيلها على واتساب ولا برسالة نصية. غالباً الرقم فيه خطأ.', 'We could not reach this number by WhatsApp or SMS. It is probably mistyped.'),
    opened: l('فُتحت، ولم يُختر المتجر بعد.', 'Opened. They have not chosen a shop yet.'),
    claimed: l('استلموها واختاروا متجرهم.', 'Claimed. They have chosen where to spend it.'),
    returned: l('أُلغيت وأعدنا المبلغ كاملاً.', 'Cancelled, and the full amount returned.'),
    expired: l(`انتهت في ${longDay(g.expiresAt, lang)} ولم يُختر متجر.`, `Expired on ${longDay(g.expiresAt, lang)} without a shop being chosen.`),
  };
  return (
    <article className="gift" data-ink={inkFor(g.amount)} data-status={g.status}>
      <Note name={g.name} amount={g.amount} foot={l(OCC[g.occasion].ar, OCC[g.occasion].en)} />
      <div>
      <header><h2 lang={script(g.name)}>{g.name}</h2><b className="money">{sar(g.amount, l)}</b><span>{l(OCC[g.occasion].ar, OCC[g.occasion].en)}{g.phone && <>{l('،', ',')} <bdi dir="ltr">{localPhone(g.phone)}</bdi></>}</span></header>
      {g.status !== 'returned' && g.status !== 'expired' && <CustodyLine at={reached[g.status]} stopped={g.status === 'failed'} stops={[{ label: l('انطلقت', 'Sent'), when: last('sent') }, { label: l('وصلت', 'Delivered'), when: last('delivered') }, { label: l('فُتحت', 'Opened'), when: last('opened') }, { label: l('اختاروا', 'Chosen'), when: last('claimed') }]} />}
      <p className="status" role="status">{line[g.status]} {(live || g.status === 'claimed') && l(`صالحة حتى ${longDay(g.expiresAt, lang)}.`, `Good until ${longDay(g.expiresAt, lang)}.`)}</p>
      {g.thanks && <blockquote dir="auto">{g.thanks}<cite>{g.name}</cite></blockquote>}
      {canManage && live && (
        <div className="actions">
          <button type="button" aria-expanded={open === 'number'} className={g.status === 'failed' ? 'btn' : 'btn btn-quiet'} onClick={() => setOpen(open === 'number' ? '' : 'number')}>{l('صحّح الرقم', 'Fix the number')}</button>
          {g.status === 'scheduled' && <button type="button" aria-expanded={open === 'time'} className="btn btn-quiet" onClick={() => setOpen(open === 'time' ? '' : 'time')}>{l('غيّر الموعد', 'Change the time')}</button>}
          {['sent', 'delivered', 'opened'].includes(g.status) && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => call('resend', {}, l('أعدنا إرسالها.', 'Sent again.'))}>{l('أعد الإرسال', 'Send again')}</button>}
          <button type="button" aria-expanded={open === 'cancel'} className="btn btn-quiet" onClick={() => setOpen(open === 'cancel' ? '' : 'cancel')}>{l('استرجع المبلغ', 'Take it back')}</button>
        </div>
      )}
      {open === 'number' && <form className="inline" onSubmit={(e) => { e.preventDefault(); void call('number', { phone }, l('حدّثنا الرقم. الرابط القديم توقف.', 'Number updated. The old link no longer works.')); }}><PhoneField label={l('الرقم الصحيح', 'The right number')} required autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} /><button className="btn" disabled={busy}>{l('حدّث وأرسل', 'Update and send')}</button></form>}
      {open === 'time' && <form className="inline" onSubmit={(e) => { e.preventDefault(); void call('time', { sendAt: time }, l('غيّرنا الموعد.', 'Time changed.')); }}><Field label={l('الموعد الجديد', 'New time')} type="datetime-local" dir="ltr" min={epochToRiyadh(now)} value={time} onChange={(e) => setTime(e.target.value)} /><button className="btn" disabled={busy}>{l('احفظ الموعد', 'Save the time')}</button></form>}
      {open === 'cancel' && <div className="inline confirm"><p>{g.status === 'opened' ? l(`${g.name} فتح الهدية وشاهدها. إن استرجعتها سيظهر له أنها لم تعد متاحة.`, `${g.name} has already seen this gift. If you take it back, they will see that it is no longer available.`) : l('يتوقف الرابط ويعود المبلغ كاملاً إلى وسيلة الدفع.', 'The link stops working and the full amount goes back to how you paid.')}</p><button type="button" className="btn btn-stop" disabled={busy} onClick={() => call('cancel', {}, l('أُلغيت.', 'Cancelled.'))}>{l(`استرجع ${sar(g.amount, l)}`, `Take back ${sar(g.amount, l)}`)}</button><button type="button" className="btn btn-quiet" onClick={() => setOpen('')}>{l('أبقِ الهدية', 'Keep the gift')}</button></div>}
      <Problem>{problem}</Problem>
      <p role="status" className={said ? 'said' : 'sr'}>{said}</p>
      {sandbox && canManage && live && g.status !== 'scheduled' && <p className="aside-note">{l('تريد تجربتها كمستلم؟', 'Want to try it as the recipient?')} <Link href="/sandbox">{l('افتح الرسائل', 'Open the messages')}</Link></p>}
      </div>
    </article>
  );
}
