import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { type GiftStatus, latinDigits, parseAmount } from '../../shared/rules.ts';
import { type ApiError, api, figure, moment, newKey, sar, useAction, useCatalogue, useLang, useLoad } from '../lib.tsx';
import { Field, Loading, Problem } from '../ui.tsx';
import { STATUS } from './mine.tsx';

const HOME: Record<string, string> = { maker: '/business', approver: '/business', cashier: '/till', ops: '/ops' };
const DEMO_STAFF: [string, string, string][] = [['khalid@sadeem.example', 'خالد، يجهّز قوائم الشركة', 'Khalid, prepares company lists'], ['maha@sadeem.example', 'مها، تعتمد الصرف', 'Maha, approves spending'], ['sami@rakwa.example', 'سامي، كاشير متجر ركوة', 'Sami, cashier at Rakwa'], ['ops@avalan.example', 'عمليات أفالان', 'Avalan operations']];

export function StaffLogin() {
  const { l } = useLang(), { sandbox } = useCatalogue(), [, go] = useLocation();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const { busy, problem, act } = useAction();
  const enter = (e: string, p: string) => act(async () => { await api('/staff/login', { email: e, password: p }); const me = await api<{ staff: { role: string } }>('/me'); go(HOME[me.staff.role]!); });
  return (
    <section className="page narrow">
      <h1>{l('الشركات والمتاجر', 'Companies and shops')}</h1>
      <form onSubmit={(e) => { e.preventDefault(); void enter(email, password); }}>
        <Field label={l('البريد', 'Email')} type="email" autoComplete="username" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label={l('كلمة المرور', 'Password')} type="password" autoComplete="current-password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Problem>{problem}</Problem><button className="btn" disabled={busy}>{l('ادخل', 'Sign in')}</button>
      </form>
      {sandbox && <><h2>{l('أو ادخل بحساب تجريبي', 'Or use a sandbox account')}</h2><ul className="rows">{DEMO_STAFF.map(([e, ar, en]) => <li key={e}><button type="button" disabled={busy} onClick={() => enter(e, 'avalan-demo')}><b>{l(ar, en)}</b><span dir="ltr">{e}</span></button></li>)}</ul></>}
    </section>
  );
}
/** Sends anyone without the right account to sign in. */
export function Gate({ error }: { error: ApiError | null }) {
  const { l } = useLang();
  if (!error) return <Loading />;
  return <section className="page narrow"><h1>{error.code === 'not_allowed' ? l('هذه الصفحة لحساب آخر', 'This page is for a different account') : l('سجّل الدخول أولاً', 'Sign in first')}</h1><Link className="btn" href="/partners">{l('إلى الدخول', 'Go to sign in')}</Link></section>;
}
export function SignOut() {
  const { l } = useLang(), [, go] = useLocation();
  return <button type="button" className="link" onClick={async () => { await api('/logout', {}); go('/partners'); }}>{l('خروج', 'Sign out')}</button>;
}

interface TillData { shop: string; spent: number; commission: number; vat: number; payable: number; settled: number; recent: { amount: number; at: number }[] }
export function Till() {
  const { l, lang } = useLang(), { shops } = useCatalogue();
  const { data, error, reload } = useLoad<TillData>('/till');
  const [code, setCode] = useState(''), [card, setCard] = useState<{ balance: number; amount: number } | null>(null), [amount, setAmount] = useState(''), [done, setDone] = useState<{ taken: number; balance: number } | null>(null);
  const input = useRef<HTMLInputElement>(null), amt = useRef<HTMLInputElement>(null), idem = useRef(newKey());
  const { busy, problem, setProblem, act } = useAction();
  useEffect(() => { if (card) amt.current?.focus(); }, [card]);
  if (!data) return <Gate error={error} />;
  const s = shops.find((x) => x.id === data.shop), a = parseAmount(amount);
  const reset = () => { setCode(''); setCard(null); setAmount(''); setDone(null); setProblem(''); idem.current = newKey(); requestAnimationFrame(() => input.current?.focus()); };
  const check = (e: FormEvent) => { e.preventDefault(); void act(async () => { const c = await api<{ balance: number; amount: number }>('/till/check', { code }); setCard(c); setAmount(''); }); };
  const take = (e: FormEvent) => { e.preventDefault(); void act(async () => { setDone(await api('/till/redeem', { code, amount: a, idem: idem.current })); await reload(); }); };
  return (
    <section className="page till">
      <div className="bar"><h1>{l(`صندوق ${s?.ar ?? ''}`, `${s?.en ?? ''} till`)}</h1><SignOut /></div>
      <div className="till-box" data-state={done ? 'done' : card ? (card.balance ? 'ok' : 'empty') : 'wait'}>
        {done ? <><p className="big">{l(`خُصم ${sar(done.taken, l)}`, `${sar(done.taken, l)} taken`)}</p><p>{l(`المتبقي للعميل ${sar(done.balance, l)}`, `Customer has ${sar(done.balance, l)} left`)}</p><button type="button" className="btn" autoFocus onClick={reset}>{l('العميل التالي', 'Next customer')}</button></>
          : card ? <form onSubmit={take}><p className="big">{card.balance ? l(`الرصيد ${sar(card.balance, l)}`, `Balance ${sar(card.balance, l)}`) : l('لا رصيد في هذه البطاقة', 'Nothing left on this card')}</p>
            {card.balance > 0 && <><div className="field"><label htmlFor="amt">{l('قيمة الفاتورة (ر.س)', 'Bill amount (SAR)')}</label><input ref={amt} id="amt" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => { idem.current = newKey(); setAmount(e.target.value); }} /></div>
              <div className="actions"><button className="btn" disabled={busy || !a}>{a ? l(`اخصم ${sar(a, l)}`, `Take ${sar(a, l)}`) : l('اخصم', 'Take')}</button><button type="button" className="btn btn-quiet" onClick={() => { idem.current = newKey(); setAmount(String(card.balance / 100)); }}>{l('كامل الرصيد', 'Full balance')}</button></div></>}
            <button type="button" className="link" onClick={reset}>{l('رمز آخر', 'Another code')}</button></form>
          : <form onSubmit={check}><label htmlFor="code">{l('رمز العميل', 'Customer’s code')}</label><input id="code" ref={input} className="code" inputMode="numeric" autoComplete="off" autoFocus dir="ltr" placeholder="0000 0000 0000" value={code} onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 '))} /><button className="btn" disabled={busy || code.replace(/\D/g, '').length !== 12}>{l('تحقق', 'Check')}</button></form>}
        <Problem>{problem}</Problem>
      </div>
      <h2>{l('مستحقاتكم', 'What you are owed')}</h2>
      <table><tbody>
        <tr><th scope="row">{l('صُرف في المتجر', 'Spent in your shop')}</th><td>{sar(data.spent, l)}</td></tr>
        <tr><th scope="row">{l('عمولة أفالان', 'Avalan commission')}</th><td>{sar(-data.commission, l)}</td></tr>
        <tr><th scope="row">{l('ضريبة العمولة 15٪', 'VAT on commission, 15%')}</th><td>{sar(-data.vat, l)}</td></tr>
        <tr><th scope="row">{l('حُوّل إليكم', 'Already paid to you')}</th><td>{sar(-data.settled, l)}</td></tr>
        <tr className="sum"><th scope="row">{l('المستحق الآن', 'Owed now')}</th><td>{sar(data.payable, l)}</td></tr>
      </tbody></table>
      {data.recent.length > 0 && <><h2>{l('آخر العمليات', 'Recent')}</h2><table><tbody>{data.recent.map((r, i) => <tr key={i}><th scope="row">{moment(r.at, lang)}</th><td>{sar(r.amount, l)}</td></tr>)}</tbody></table></>}
    </section>
  );
}

interface OpsData { proof: { ok: boolean; checks: { id: string; ledger: number; records: number }[] }; cash: number; commission: number; fees: number; vat: number; byStatus: Partial<Record<GiftStatus, number>>; refundsQueued: number; stuck: { id: string; name: string; phone: string; amount: number; sendAt: number; kind: string }[]; shops: { id: string; payable: number }[]; audit: { actor: string; action: string; ref: string; at: number }[] }
export function Ops() {
  const { l, lang } = useLang(), { shops } = useCatalogue();
  const { data: d, error, reload } = useLoad<OpsData>('/ops', undefined, 8000);
  const { busy, problem, act } = useAction();
  if (!d) return <Gate error={error} />;
  const CHECK: Record<string, [string, string]> = { zero_sum: ['مجموع القيود', 'Sum of all entries'], gifts_owed: ['هدايا لم تُستلم', 'Unclaimed gifts'], cards_owed: ['أرصدة البطاقات', 'Card balances'], pots_owed: ['قطّات مفتوحة', 'Open qattahs'], refunds_owed: ['مبالغ في طريقها للرد', 'Refunds on the way'], cash: ['النقد مقابل مزوّد الدفع', 'Cash against the payment provider'], companies: ['أرصدة الشركات', 'Company balances'], shops: ['مستحقات المتاجر', 'Owed to shops'], income: ['العمولات والرسوم', 'Commission and fees'], vat: ['الضريبة', 'VAT'] };
  const ACT: Record<string, [string, string]> = { 'batch.submit': ['جهّز دفعة', 'Prepared a list'], 'batch.approve': ['اعتمد دفعة', 'Approved a list'], 'batch.reject': ['رفض دفعة', 'Rejected a list'], 'shop.settle': ['حوّل لمتجر', 'Paid a shop'], 'balance.topup': ['أضاف رصيداً', 'Added funds'], 'gift.number': ['صحّح رقم هدية', 'Corrected a gift number'], 'gift.resend': ['أعاد إرسال هدية', 'Sent a gift again'], 'gift.cancel': ['استرجع هدية', 'Took a gift back'] };
  return (
    <section className="page">
      <div className="bar"><h1>{l('العمليات', 'Operations')}</h1><SignOut /></div>
      <p className="verdict" data-ok={d.proof.ok || undefined}>{d.proof.ok ? l('الدفاتر متوازنة.', 'The books balance.') : l('الدفاتر غير متوازنة. أوقف التحويلات وراجع الفروقات أدناه.', 'The books do not balance. Stop payouts and review the differences below.')}</p>
      <div className="scroll"><table><thead><tr><th scope="col">{l('التحقق', 'Check')}</th><th scope="col">{l('الدفتر', 'Ledger')}</th><th scope="col">{l('السجلات', 'Records')}</th><th scope="col">{l('الفرق', 'Difference')}</th></tr></thead>
        <tbody>{d.proof.checks.map((c) => <tr key={c.id}><th scope="row">{l(...CHECK[c.id]!)}</th><td>{figure(c.ledger)}</td><td>{figure(c.records)}</td><td>{figure(c.ledger - c.records)}</td></tr>)}</tbody></table></div>
      <h2>{l('هدايا متعثرة', 'Stuck gifts')}</h2>
      {d.stuck.length === 0 ? <p>{l('لا شيء متعثر.', 'Nothing is stuck.')}</p> : <div className="scroll"><table><tbody>{d.stuck.map((g) => <tr key={g.id}><th scope="row">{g.name}</th><td dir="ltr">{g.phone}</td><td>{sar(g.amount, l)}</td><td>{g.kind === 'business' ? l('ظاهرة للشركة', 'Shown to the company') : l('أُبلغ المرسل', 'Sender was told')}</td></tr>)}</tbody></table></div>}
      <h2>{l('مستحقات المتاجر', 'Owed to shops')}</h2>
      <Problem>{problem}</Problem>
      {d.shops.length === 0 ? <p>{l('لا مستحقات الآن.', 'Nothing owed right now.')}</p> : <table><tbody>{d.shops.map((m) => { const s = shops.find((x) => x.id === m.id); return <tr key={m.id}><th scope="row">{s ? l(s.ar, s.en) : m.id}</th><td>{sar(m.payable, l)}</td><td><button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act(async () => { await api('/ops/settle', { merchantId: m.id }); await reload(); })}>{l('حوّل', 'Pay')}</button></td></tr>; })}</tbody></table>}
      <div className="cols">
        <div><h2>{l('الهدايا', 'Gifts')}</h2><table><tbody>{(Object.keys(STATUS) as GiftStatus[]).map((k) => <tr key={k}><th scope="row">{l(...STATUS[k])}</th><td>{d.byStatus[k] ?? 0}</td></tr>)}</tbody></table></div>
        <div><h2>{l('الدخل', 'Income')}</h2><table><tbody>
          <tr><th scope="row">{l('عمولات', 'Commission')}</th><td>{sar(d.commission, l)}</td></tr><tr><th scope="row">{l('رسوم الشركات', 'Company fees')}</th><td>{sar(d.fees, l)}</td></tr>
          <tr><th scope="row">{l('ضريبة مستحقة', 'VAT payable')}</th><td>{sar(d.vat, l)}</td></tr><tr><th scope="row">{l('النقد', 'Cash held')}</th><td>{sar(d.cash, l)}</td></tr>
        </tbody></table></div>
      </div>
      {d.audit.length > 0 && <><h2>{l('سجل الإجراءات', 'Audit log')}</h2><div className="scroll"><table><tbody>{d.audit.map((a, i) => <tr key={i}><th scope="row">{l(...(ACT[a.action] ?? [a.action, a.action]))}</th><td dir="ltr">{a.actor}</td><td>{moment(a.at, lang)}</td></tr>)}</tbody></table></div></>}
    </section>
  );
}
