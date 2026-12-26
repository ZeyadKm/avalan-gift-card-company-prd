import { type InputHTMLAttributes, type ReactNode, useEffect, useId, useRef } from 'react';
import qrcode from 'qrcode-generator';
import { PAY_METHODS, type PayMethod } from '../shared/rules.ts';
import { useCatalogue, useLang } from './lib.tsx';

export function Field({ label, hint, error, children, ...p }: { label: string; hint?: ReactNode; error?: string; children?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field" data-bad={error ? '' : undefined}>
      <label htmlFor={id}>{label}</label>
      {children ? <div className="field-wrap">{children}</div> : <input id={id} aria-invalid={!!error || undefined} aria-describedby={hint || error ? `${id}h` : undefined} {...p} />}
      {(error || hint) && <small id={`${id}h`}>{error || hint}</small>}
    </div>
  );
}
export const PhoneField = (p: Parameters<typeof Field>[0]) => <Field type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05X XXX XXXX" {...p} />;
export function Area({ label, value, onChange, max, rows = 3, hint, placeholder }: { label: string; value: string; onChange: (v: string) => void; max: number; rows?: number; hint?: ReactNode; placeholder?: string }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><textarea id={id} rows={rows} maxLength={max} value={value} dir={value ? 'auto' : undefined} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />{hint && <small>{hint}</small>}</div>;
}
export function Choice<T extends string>({ legend, value, onChange, options, hideLegend }: { legend: string; value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode }[]; hideLegend?: boolean }) {
  const name = useId();
  return (
    <fieldset className="choice"><legend className={hideLegend ? 'sr' : ''}>{legend}</legend>
      <div>{options.map((o) => <label key={o.id}><input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} /><span>{o.label}</span></label>)}</div>
    </fieldset>
  );
}
const PAY: Record<PayMethod, [string, string]> = { mada: ['مدى', 'mada'], apple_pay: ['Apple Pay', 'Apple Pay'], stc_pay: ['STC Pay', 'STC Pay'], card: ['بطاقة ائتمانية', 'Credit card'] };
export function PayChoice({ value, onChange, decline, onDecline }: { value: PayMethod; onChange: (m: PayMethod) => void; decline: boolean; onDecline: (v: boolean) => void }) {
  const { l } = useLang(), { sandbox } = useCatalogue();
  return (
    <>
      <Choice legend={l('طريقة الدفع', 'Pay with')} value={value} onChange={onChange} options={PAY_METHODS.map((m) => ({ id: m, label: l(...PAY[m]) }))} />
      {sandbox && <label className="tick"><input type="checkbox" checked={decline} onChange={(e) => onDecline(e.target.checked)} />{l('للتجربة: اجعل الدفع يُرفض', 'For testing: make this payment fail')}</label>}
    </>
  );
}
/** Announces a problem and moves the reader to it. */
export function Problem({ children }: { children: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (children) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [children]);
  return <p ref={ref} role="alert" className={children ? 'problem' : 'sr'}>{children}</p>;
}
export function Qr({ text, label }: { text: string; label: string }) {
  const q = qrcode(0, 'M');
  q.addData(text); q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg className="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label={label}><rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={d} fill="#14151f" shapeRendering="crispEdges" /></svg>;
}
export const Loading = () => { const { l } = useLang(); return <p className="loading" role="status">{l('لحظة…', 'One moment…')}</p>; };
export function Icon({ name }: { name: 'arrow' | 'plus' | 'close' | 'check' }) {
  const d = { arrow: 'M4 12h15M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5' }[name];
  return <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
export async function copy(text: string) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
