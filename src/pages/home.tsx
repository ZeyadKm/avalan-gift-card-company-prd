import { type CSSProperties, type FormEvent, useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { epochToRiyadh, MAX_GIFT, MIN_GIFT, parseAmount } from '../../shared/rules.ts';
import { CAT, OCC, comingUp, day, draft, figure, hijri, sar, script, useCatalogue, useLang } from '../lib.tsx';
import { CustodyLine, Note, Rosette, inkFor } from '../note.tsx';
import { Icon } from '../ui.tsx';

const NOTES = [50, 100, 300, 500, 1000];

export function Home() {
  const { l, lang } = useLang(), { shops, now } = useCatalogue(), [, go] = useLocation();
  const [name, setName] = useState(draft.name ?? '');
  const [amount, setAmount] = useState(draft.amount ?? 100_00);
  const [other, setOther] = useState('');
  const shown = name.trim() || l('نورة', 'Noura');
  const soon = useMemo(() => comingUp(now), [now]);
  const typed = parseAmount(other), wrong = other !== '' && (typed === null || typed < MIN_GIFT || typed > MAX_GIFT);
  const start = (e: FormEvent) => { e.preventDefault(); if (wrong) return; Object.assign(draft, { name: name.trim(), amount, occasion: undefined, sendAt: undefined, many: false }); go('/send'); };

  return (
    <div className="home" data-ink={inkFor(amount)}>
      <section className="hero">
        <Rosette name={shown} className="hero-rosette" dense />
        <h1>{l('هدية باسمهم، يصرفونها بكيفهم.', 'A gift in their name, spent their way.')}</h1>
        <form onSubmit={start}>
          <Note name={shown} amount={amount} foot={`${day(now, lang)}  ·  ${hijri(now, lang)}`} label={<label htmlFor="to">{l('هدية إلى', 'A gift for')}</label>}>
            <input id="to" className="note-name" lang={script(shown)} value={name} maxLength={60} dir="auto" autoComplete="off" placeholder={l('نورة', 'Noura')} onChange={(e) => setName(e.target.value)} />
          </Note>
          <div className="hero-foot">
            <fieldset className="denoms"><legend className="sr">{l('المبلغ بالريال', 'Amount in riyals')}</legend>
              {NOTES.map((n) => <label key={n} data-ink={inkFor(n * 100)}><input type="radio" name="amount" checked={!other && amount === n * 100} onChange={() => { setOther(''); setAmount(n * 100); }} /><span>{n}</span></label>)}
              <input className="denom-other" inputMode="decimal" dir="ltr" aria-label={l('مبلغ آخر بالريال', 'Another amount in riyals')} aria-invalid={wrong || undefined} aria-describedby="amt" placeholder={l('مبلغ آخر', 'Other')} value={other}
                onChange={(e) => { setOther(e.target.value); const a = parseAmount(e.target.value); if (a !== null && a >= MIN_GIFT && a <= MAX_GIFT) setAmount(a); }} />
            </fieldset>
            <button className="btn btn-go">{l('كمّل الهدية', 'Continue the gift')}<Icon name="arrow" /></button>
          </div>
          <p id="amt" className="hero-hint" role={wrong ? 'alert' : undefined}>{wrong ? l('المبلغ بين 25 و5,000 ريال.', 'Choose between SAR 25 and 5,000.') : l('توصلهم على واتساب. بدون رسوم، وبدون تحميل تطبيق.', 'It arrives on WhatsApp. No fees, and no app to download.')}</p>
        </form>
      </section>

      <section className="follow">
        <div>
          <h2>{l('ما تنتهي عند الدفع', 'Paying is not the end of it')}</h2>
          <p>{l('تشوف هديتك وهي تنطلق وتوصل وتنفتح. الرقم غلط؟ صحّحه بنفسك. غيّرت رأيك؟ استرجع المبلغ كاملاً ما دام المتجر لم يُختر بعد.', 'Watch it leave, land and open. Wrong number? Fix it yourself. Changed your mind? Take the full amount back, any time before they choose a shop.')}</p>
        </div>
        <CustodyLine at={2} stops={[{ label: l('انطلقت', 'Sent') }, { label: l('وصلت', 'Delivered') }, { label: l('فُتحت', 'Opened') }, { label: l('اختاروا متجرهم', 'Shop chosen') }]} />
        <p className="follow-end">{l('أمامهم سنتان لصرفها، والتاريخ واضح لك ولهم. ما لم يُصرف قبله ينتهي.', 'They have two years to spend it, and you both see the date. Anything unspent by then expires.')}</p>
      </section>

      <section className="pot-band" data-ink="cobalt">
        <div className="pot-names" aria-hidden="true">
          {(lang === 'ar' ? ['هند', 'أبو سعود', 'سارة', 'ماجد', 'أم خالد', 'ريان'] : ['Hind', 'Abu Saud', 'Sara', 'Majed', 'Um Khalid', 'Rayan']).map((n, i) => <span key={n} style={{ '--i': i } as CSSProperties}><Rosette name={n} /><b>{n}</b></span>)}
        </div>
        <div>
          <h2>{l('قطّة؟ كلٌّ يدفع نصيبه', 'Chipping in? Everyone pays their own share')}</h2>
          <p>{l('افتح قطّة وشارك رابطها في القروب. كل واحد يكتب اسمه وأمنيته ويدفع اللي يقدر عليه، وتوصل هدية واحدة منكم كلكم. ما يظهر للقروب كم دفع كل شخص.', 'Open a qattah and drop the link in the group. Everyone adds a name, a wish and whatever they can. It arrives as one gift from all of you, and the group never sees who gave how much.')}</p>
          <p className="row"><Link className="btn btn-paper" href="/qattah">{l('افتح قطّة', 'Open a qattah')}</Link><Link className="link" href="/q/demo-qattah">{l('شاهد قطّة مثال', 'See an example')}</Link></p>
        </div>
      </section>

      <section className="soon">
        <h2>{l('جهّزها اليوم، توصل في وقتها', 'Set it up today, it lands on the day')}</h2>
        <ol>
          {soon.map((o) => (
            <li key={o.occasion}>
              <b>{l(OCC[o.occasion].ar, OCC[o.occasion].en)}</b>
              <span>{day(o.at, lang)}<small>{o.moon ? l(`${hijri(o.at, lang)}، حسب الرؤية`, `${hijri(o.at, lang)}, subject to moon sighting`) : hijri(o.at, lang)}</small></span>
              <Link href="/send" className="link" onClick={() => Object.assign(draft, { occasion: o.occasion, sendAt: `${epochToRiyadh(o.at).slice(0, 10)}T08:00`, many: o.occasion.startsWith('eid') })}>
                {o.occasion.startsWith('eid') ? l('جهّز العيديات', 'Prepare Eidiya') : l('جهّز هدية', 'Prepare a gift')}<span className="sr"> {l(OCC[o.occasion].ar, OCC[o.occasion].en)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="shops">
        <h2>{l('هدية واحدة، وثلاثة متاجر إن أرادوا', 'One gift, up to three shops')}</h2>
        <p>{l('أنت ترسل المبلغ، وهم يوزعونه. هذه متاجر من خيالنا لتجربة الفكرة، وستحل محلها متاجر حقيقية عند الإطلاق.', 'You send the amount, they decide how to divide it. These shops are invented for the demo and will be replaced by real ones at launch.')}</p>
        <ul>{shops.map((s) => <li key={s.id}><b>{l(s.ar, s.en)}</b><span>{l(...CAT[s.category]!)}{l('،', ',')} {l(`من ${figure(s.min)} ر.س`, `from ${sar(s.min, l)}`)}</span></li>)}</ul>
      </section>

      <section className="firms" data-ink="violet">
        <div>
        <h2>{l('لفريقك كله، بملف واحد', 'For the whole team, from one file')}</h2>
        <p>{l('ارفع قائمة الأسماء. نوضّح لك الصف الذي فيه خطأ قبل الدفع، ويعتمدها شخص ثانٍ، وتستلم إيصالاً. تدفع قيمة الهدايا فقط، بلا رسوم.', 'Upload a list of names. We point to any row with a mistake before you pay, a second person approves it, and you get a receipt. You pay the value of the gifts and nothing on top.')}</p>
        <Link className="btn btn-paper" href="/partners">{l('جرّب حساب الشركات', 'Try the company account')}</Link>
        </div>
        <table aria-label={l('مثال على قائمة فيها خطأ', 'Example list with a mistake')}><tbody>
          {(lang === 'ar' ? [['نورة العتيبي', '0501112201', '250'], ['فهد الحربي', '050111220', '250'], ['لمى الشمري', '0501112203', '400']] : [['Noura Alotaibi', '0501112201', '250'], ['Fahad Alharbi', '050111220', '250'], ['Lama Alshammari', '0501112203', '400']]).map(([n, p, a], i) => (
            <tr key={n} data-bad={i === 1 || undefined}><th scope="row">{n}</th><td dir="ltr">{p}{i === 1 && <small dir={lang === 'ar' ? 'rtl' : 'ltr'}>{l('ينقصه رقم', 'One digit short')}</small>}</td><td>{a}</td></tr>))}
        </tbody></table>
      </section>
    </div>
  );
}
