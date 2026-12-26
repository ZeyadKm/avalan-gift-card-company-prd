import { Link } from 'wouter';
import { localPhone } from '../../shared/rules.ts';
import { DEMO, api, fullDay, moment, startOver, useAction, useLang, useLoad } from '../lib.tsx';
import { Loading, Problem } from '../ui.tsx';

interface M { id: number; phone: string; channel: string; kind: string; body: string; link: string | null; status: string; at: number }
export function Sandbox() {
  const { l, lang } = useLang();
  const { data, reload } = useLoad<M[]>('/sandbox/messages', undefined, 4000);
  const cat = useLoad<{ now: number }>('/catalogue');
  const { busy, problem, act } = useAction();
  const skip = (days: number) => act(async () => { await api('/sandbox/advance', { days }); await Promise.all([reload(), cat.reload()]); });
  return (
    <section className="page">
      <h1>{l('كواليس التجربة', 'Behind the sandbox')}</h1>
      <p className="lede">{l('هنا كل رسالة كانت ستصل على واتساب أو برسالة نصية. افتح رابط هدية لتجربها كمستلم، والأرقام الأربعة هي آخر أرقام الجوال الظاهر.', 'Every message that would have gone out by WhatsApp or SMS. Open a gift link to try it as the recipient. The four digits are the end of the number shown.')}</p>
      <div className="clock"><p>{cat.data && fullDay(cat.data.now, lang)}</p><div className="actions">{([[1, 'يوم', '1 day'], [3, '3 أيام', '3 days'], [732, 'سنتين', '2 years']] as const).map(([d, ar, en]) => <button key={d} type="button" className="btn btn-quiet" disabled={busy} onClick={() => skip(d)}>{l(`قدّم ${ar}`, `Skip ${en}`)}</button>)}</div></div>
      <p className="aside-note">{l('رقم ينتهي بـ 0000 يفشل توصيله. ورقم ينتهي بـ 0001 ليس لديه واتساب.', 'A number ending 0000 always fails. A number ending 0001 has no WhatsApp.')}</p>
      {DEMO && <p className="aside-note">{l('كل ما تفعله هنا محفوظ في متصفحك فقط، ولا يراه غيرك.', 'Everything you do here stays in your own browser. Nobody else sees it.')} <button type="button" className="link" onClick={() => void startOver()}>{l('ابدأ من جديد', 'Start over')}</button></p>}
      <Problem>{problem}</Problem>
      {!data ? <Loading /> : data.length === 0 ? <p>{l('لا رسائل بعد.', 'No messages yet.')} <Link href="/send">{l('أرسل هدية أولاً', 'Send a gift first')}</Link></p> : (
        <ul className="messages">{data.map((m) => <li key={m.id} data-channel={m.channel}><header><bdi dir="ltr">{localPhone(m.phone)}</bdi><span>{m.channel === 'sms' ? l('رسالة نصية', 'SMS') : l('واتساب', 'WhatsApp')}{l('،', ',')} {{ delivered: l('وصلت', 'delivered'), failed: l('فشلت', 'failed'), queued: l('في الانتظار', 'queued'), cancelled: l('أُلغيت', 'cancelled') }[m.status]}</span><time>{moment(m.at, lang)}</time></header><p dir="auto">{m.body}</p>{m.link && m.status === 'delivered' && <Link className="link" href={m.link}>{l('افتح الرابط', 'Open the link')}</Link>}</li>)}</ul>
      )}
    </section>
  );
}
