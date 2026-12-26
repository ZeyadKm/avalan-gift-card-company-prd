import { type FormEvent, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { MAX_GIFT, MAX_RECIPIENTS, MIN_GIFT, OCCASIONS, type Occasion, type PayMethod, epochToRiyadh, isPlainName, normalisePhone, parseAmount, riyadhToEpoch, validUntil } from '../../shared/rules.ts';
import { OCC, api, draft, fullDay, giftCount, hijri, longDay, keep, newKey, sar, useAction, useCatalogue, useLang, useOnce } from '../lib.tsx';
import { Note, inkFor } from '../note.tsx';
import { Area, Choice, Field, Icon, PayChoice, PhoneField, Problem } from '../ui.tsx';

interface Person { key: string; name: string; phone: string; amount: string }
const person = (p: Partial<Person> = {}): Person => ({ key: newKey(), name: '', phone: '', amount: '100', ...p });

export function Send() {
  const { l, lang } = useLang(), { shops, now } = useCatalogue(), [, go] = useLocation();
  const [people, setPeople] = useState<Person[]>(() => {
    const amount = String((draft.amount ?? (draft.many ? 50_00 : 100_00)) / 100);
    return draft.many ? [person({ amount }), person({ amount }), person({ amount })] : [person({ name: draft.name ?? '', amount })];
  });
  const [occasion, setOccasion] = useState<Occasion>(draft.occasion ?? 'birthday');
  const [message, setMessage] = useState('');
  const [shop, setShop] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>(draft.sendAt ? 'later' : 'now');
  const [sendAt, setSendAt] = useState(draft.sendAt ?? '');
  const [payerName, setPayerName] = useState(keep.get('payerName') ?? '');
  const [payerPhone, setPayerPhone] = useState(keep.get('payerPhone') ?? '');
  const [method, setMethod] = useState<PayMethod>('mada');
  const [decline, setDecline] = useState(false);
  const [tried, setTried] = useState(false);
  const [focus, setFocus] = useState(0);
  const once = useOnce();
  const form = useRef<HTMLFormElement>(null);
  const { busy, problem, act } = useAction();

  const set = (i: number, p: Partial<Person>) => { setPeople((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x))); };
  const checks = people.map((p) => { const a = parseAmount(p.amount); return { name: !p.name.trim() || !isPlainName(p.name), phone: !normalisePhone(p.phone), amount: a === null || a < MIN_GIFT || a > MAX_GIFT, value: a ?? 0 }; });
  const badPayer = !payerName.trim() || !isPlainName(payerName);
  const total = checks.reduce((s, c) => s + (c.amount ? 0 : c.value), 0);
  const late = when === 'later' && !(riyadhToEpoch(sendAt) > now);
  const chosen = shops.find((s) => s.id === shop);
  const tooSmall = !!chosen && checks.some((c) => !c.amount && c.value < chosen.min);
  const bad = checks.some((c) => c.name || c.phone || c.amount) || late || tooSmall || badPayer || !normalisePhone(payerPhone);
  const lead = people[Math.min(focus, people.length - 1)]!, leadAmount = checks[Math.min(focus, people.length - 1)]!.value || 100_00;
  const arrives = useMemo(() => { const t = when === 'later' ? riyadhToEpoch(sendAt) : now; return Number.isNaN(t) ? now : t; }, [when, sendAt, now]);
  const T = (c: boolean, ar: string, en: string) => (tried && c ? l(ar, en) : undefined);

  const pay = (e: FormEvent) => {
    e.preventDefault(); setTried(true);
    if (bad) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    void act(async () => {
      const order = {
        payerName, payerPhone, lang, occasion, message: message || l(OCC[occasion].wordsAr, OCC[occasion].wordsEn), merchantId: shop || null,
        sendAt: when === 'later' ? sendAt : null, gifts: people.map((p, i) => ({ name: p.name.trim(), phone: p.phone, amount: checks[i]!.value })),
      };
      const o = await api<{ token: string; manageKey: string }>('/orders', { ...order, idem: once.key(order), method, simulateDecline: decline || undefined });
      keep.set(`manage:${o.token}`, o.manageKey); keep.set('payerName', payerName); keep.set('payerPhone', payerPhone);
      for (const k of Object.keys(draft) as (keyof typeof draft)[]) delete draft[k];
      go(`/t/${o.token}`);
    });
  };

  return (
    <div className="page compose" data-ink={inkFor(leadAmount)}>
      <aside><Note name={lead.name.trim() || l('الاسم هنا', 'Their name')} amount={leadAmount} foot={`${l(OCC[occasion].ar, OCC[occasion].en)}  ·  ${hijri(arrives, lang)}`} /></aside>
      <form ref={form} onSubmit={pay} noValidate>
        <h1>{people.length > 1 ? l('هدايا لأكثر من شخص', 'Gifts for several people') : l('لمن الهدية؟', 'Who is it for?')}</h1>
        {people.map((p, i) => (
          <div className="person" key={p.key} onFocus={() => setFocus(i)}>
            <Field label={l('الاسم', 'Name')} value={p.name} maxLength={60} autoComplete="off" dir="auto" error={T(checks[i]!.name, 'اكتب الاسم، بلا روابط', 'Add a name, without links')} onChange={(e) => set(i, { name: e.target.value })} />
            <PhoneField label={l('جوال المستلم', 'Their mobile')} autoComplete="off" value={p.phone} error={T(checks[i]!.phone, 'رقم جوال سعودي يبدأ بـ 05', 'A Saudi mobile starting 05')} onChange={(e) => set(i, { phone: e.target.value })} />
            <Field label={l('المبلغ (ر.س)', 'Amount (SAR)')} inputMode="decimal" dir="ltr" value={p.amount} error={T(checks[i]!.amount, 'من 25 إلى 5,000', '25 to 5,000')} onChange={(e) => set(i, { amount: e.target.value })} />
            {people.length > 1 && <button type="button" className="icon-btn" aria-label={l(`احذف ${p.name || 'هذا الشخص'}`, `Remove ${p.name || 'this person'}`)} onClick={() => { setPeople((a) => a.filter((_, j) => j !== i)); }}><Icon name="close" /></button>}
          </div>
        ))}
        {people.length < MAX_RECIPIENTS && <button type="button" className="add" onClick={() => { setPeople((a) => [...a, person({ amount: a.at(-1)!.amount })]); setFocus(people.length); }}><Icon name="plus" />{l('أضف شخصاً آخر', 'Add another person')}</button>}

        <h2>{l('المناسبة والكلمة', 'Occasion and message')}</h2>
        <Choice legend={l('المناسبة', 'Occasion')} hideLegend value={occasion} onChange={setOccasion} options={OCCASIONS.map((o) => ({ id: o, label: l(OCC[o].ar, OCC[o].en) }))} />
        <Area label={l('كلمتك لهم', 'Your message')} max={400} value={message} onChange={setMessage} placeholder={l(OCC[occasion].wordsAr, OCC[occasion].wordsEn)} hint={l('إن تركتها فارغة أرسلنا النص الظاهر.', 'Leave it empty to send the words shown.')} />

        <h2>{l('أين يصرفونها؟', 'Where can they spend it?')}</h2>
        <div className="field"><label htmlFor="shop" className="sr">{l('المتجر', 'Shop')}</label>
          <select id="shop" value={shop} aria-invalid={(tried && tooSmall) || undefined} onChange={(e) => setShop(e.target.value)}>
            <option value="">{l('يختارون بأنفسهم (الأفضل)', 'They choose (recommended)')}</option>
            {shops.map((s) => <option key={s.id} value={s.id}>{l(s.ar, s.en)}{l('،', ',')} {l(`من ${s.min / 100} ر.س`, `from SAR ${s.min / 100}`)}</option>)}
          </select>
          <small>{tooSmall ? l(`هذا المتجر يبدأ من ${chosen!.min / 100} ر.س.`, `This shop starts at SAR ${chosen!.min / 100}.`) : shop ? l('نقترحه عليهم، ويقدرون يغيّرونه.', 'We suggest it to them, and they can still change it.') : l('يوزعونها على متجر إلى ثلاثة.', 'They can divide it between one and three shops.')}</small>
        </div>

        <h2>{l('متى توصل؟', 'When should it arrive?')}</h2>
        <Choice legend={l('الوقت', 'Time')} hideLegend value={when} onChange={(v) => { setWhen(v); if (v === 'later' && !sendAt) setSendAt(`${epochToRiyadh(now + 86_400_000).slice(0, 10)}T08:00`); }} options={[{ id: 'now', label: l('الآن', 'Now') }, { id: 'later', label: l('في وقت أحدده', 'At a time I choose') }]} />
        {when === 'later' && <Field label={l('التاريخ والوقت بتوقيت الرياض', 'Date and time in Riyadh')} type="datetime-local" dir="ltr" value={sendAt} min={epochToRiyadh(now)} error={late ? l('اختر وقتاً قادماً', 'Choose a later time') : undefined} hint={late ? undefined : `${fullDay(arrives, lang)}${l('،', ',')} ${hijri(arrives, lang)}`} onChange={(e) => setSendAt(e.target.value)} />}

        <h2>{l('منك أنت', 'From you')}</h2>
        <div className="pair">
          <Field label={l('اسمك كما يظهر لهم', 'Your name, as they will see it')} autoComplete="name" maxLength={60} dir="auto" value={payerName} error={T(badPayer, 'اكتب اسمك، بلا روابط', 'Add your name, without links')} onChange={(e) => setPayerName(e.target.value)} />
          <PhoneField label={l('جوالك', 'Your mobile')} value={payerPhone} hint={l('نخبرك عليه إذا تعثّر التوصيل.', 'So we can tell you if delivery fails.')} error={T(!normalisePhone(payerPhone), 'رقم جوال سعودي يبدأ بـ 05', 'A Saudi mobile starting 05')} onChange={(e) => setPayerPhone(e.target.value)} />
        </div>
        <PayChoice value={method} onChange={setMethod} decline={decline} onDecline={setDecline} />
        <Problem>{tried && bad ? l('راجع الحقول المعلّمة قبل الدفع.', 'Check the marked fields before paying.') : problem}</Problem>
        <div className="paybar">
          <p><span>{people.length > 1 ? `${giftCount(people.length, l)}${l('، بدون رسوم', ', no fees')}` : l('بدون رسوم', 'No fees')}<small>{l(`صالحة حتى ${longDay(validUntil(arrives), lang)}`, `Good until ${longDay(validUntil(arrives), lang)}`)}</small></span><b>{sar(total, l)}</b></p>
          <button className="btn" disabled={busy}>{busy ? l('جارٍ الدفع…', 'Paying…') : when === 'later' ? l('ادفع وجدول', 'Pay and schedule') : l('ادفع وأرسل', 'Pay and send')}</button>
        </div>
      </form>
    </div>
  );
}
