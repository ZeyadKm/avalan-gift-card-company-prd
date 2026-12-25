import { type CSSProperties, memo, type ReactNode, useMemo } from 'react';
import { figure, script, useLang } from './lib.tsx';

/** Denomination sets the ink, as it does on real notes. */
export type Ink = 'green' | 'yellow' | 'blue' | 'purple' | 'pink';
export const inkFor = (h: number): Ink => (h < 100_00 ? 'green' : h < 250_00 ? 'yellow' : h < 500_00 ? 'blue' : h < 1000_00 ? 'purple' : 'pink');

function dice(seed: string) {
  let h = 2166136261;
  for (const ch of seed.trim() || '؟') h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** One lathe-cut ring: the same closed curve drawn n times, each a step further round. */
function ring(r0: number, a: number, b: number, k: number, m: number, n: number) {
  let d = '';
  const steps = Math.max(120, k * 14);
  for (let i = 0; i < n; i++) {
    const f = (i / n) * Math.PI * 2;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * Math.PI * 2, r = r0 + a * Math.cos(k * t + f) + b * Math.cos(m * t - f);
      d += `${s ? 'L' : 'M'}${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`;
    }
    d += 'Z';
  }
  return d;
}
/** Heavy at the rim, hairline at the heart, as a burin cuts it. */
const WEIGHT = [1.25, 0.85, 0.55];
/** The same name always engraves the same rosette. Radius 100. */
export function engrave(name: string, dense = false) {
  const r = dice(name), pick = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const k = pick(7, 13);
  const cuts = [[82, 9 + r() * 7, 2, k * 2, k, 7], [58, 12 + r() * 6, 3 + r() * 3, k, pick(3, 6), 9], [37, 5 + r() * 5, 1.5, pick(8, 15), 3, 6]] as const;
  return cuts.map(([r0, a, b, m, j, n]) => ring(r0, a, b, m, j, dense ? n * 2 : n));
}
export const Rosette = memo(function Rosette({ name, className, dense }: { name: string; className?: string; dense?: boolean }) {
  const rings = useMemo(() => engrave(name, dense), [name, dense]);
  return (
    <svg viewBox="-102 -102 204 204" className={`rosette ${className ?? ''}`} aria-hidden="true">
      {rings.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={WEIGHT[i]} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
});

/** A strip of interleaved waves, used for borders and for the delivery line. */
export function waves(width: number, height: number, length: number, n: number) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const f = (i / n) * Math.PI * 2;
    for (let s = 0, last = Math.ceil((width * 14) / length); s <= last; s++) { const x = Math.min(width, (s * length) / 14); d += `${x ? 'L' : 'M'}${x.toFixed(1)} ${(height / 2 + (height / 2 - 1) * Math.sin((x / length) * Math.PI * 2 + f)).toFixed(1)}`; }
  }
  return d;
}
const BAND = waves(1000, 26, 62, 6);
const FIELD = Array.from({ length: 23 }, (_, i) => {
  let d = '';
  for (let x = 0; x <= 1000; x += 20) d += `${x ? 'L' : 'M'}${x} ${(i * 21 + 10 * Math.sin(x / 90 + i * 0.5) + 7 * Math.sin(x / 37 - i * 0.3)).toFixed(1)}`;
  return d;
}).join('');

export function Note({ name, amount, label, foot, children, className = '', sealed }: {
  name: string; amount: number | null; label?: ReactNode; foot?: ReactNode; children?: ReactNode; className?: string; sealed?: boolean;
}) {
  const { l } = useLang();
  const len = Math.max(name.length, 4), corner = sealed || amount === null ? null : figure(amount);
  return (
    <div className={`note ${className}`} data-ink={amount === null ? undefined : inkFor(amount)} style={{ '--fit': Math.min(1, 9 / len) } as CSSProperties}>
      <svg className="note-field" viewBox="0 0 1000 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={FIELD} /></svg>
      <svg className="note-band" viewBox="0 0 1000 26" preserveAspectRatio="none" aria-hidden="true"><path d={BAND} /></svg>
      <svg className="note-band note-band-end" viewBox="0 0 1000 26" preserveAspectRatio="none" aria-hidden="true"><path d={BAND} /></svg>
      <span className="note-micro" aria-hidden="true">{`${name} · `.repeat(Math.ceil(480 / (name.length + 3)))}</span>
      {corner && <><span className="note-corner" aria-hidden="true">{corner}</span><span className="note-corner note-corner-end" aria-hidden="true">{corner}</span></>}
      <div className="note-seal">
        <Rosette name={name} />
        <div className="note-figure">
          {sealed || amount === null ? <span className="note-closed">{l('هدية', 'Gift')}</span> : <><b data-long={figure(amount).length > 4 || undefined}>{figure(amount)}</b><span>{l('ريال', 'riyals')}</span></>}
        </div>
      </div>
      <div className="note-body">
        <span className="note-label">{label ?? l('هدية إلى', 'A gift for')}</span>
        {children ?? <span className="note-name" dir="auto" lang={script(name)}>{name}</span>}
        {foot && <span className="note-foot">{foot}</span>}
      </div>
    </div>
  );
}

/** The same border for anything else worth engraving, such as a code card. */
export const Band = () => <svg className="note-band" viewBox="0 0 1000 26" preserveAspectRatio="none" aria-hidden="true"><path d={BAND} /></svg>;

const LINE = waves(400, 22, 50, 4);
/** One unbroken line from sender to recipient. The inked part is how far the gift has come. */
export function CustodyLine({ stops, at, stopped }: { stops: { label: string; when?: string }[]; at: number; stopped?: boolean }) {
  const pct = stops.length > 1 ? (Math.max(at, 0) / (stops.length - 1)) * 100 : 0;
  return (
    <div className={`line ${stopped ? 'line-stopped' : ''}`}>
      <div className="line-track" aria-hidden="true">
        <svg viewBox="0 0 400 22" preserveAspectRatio="none"><path d={LINE} /></svg>
        <div className="line-done" style={{ '--pct': `${pct}%` } as CSSProperties}><svg viewBox="0 0 400 22" preserveAspectRatio="none"><path d={LINE} /></svg></div>
      </div>
      <ol>{stops.map((s, i) => <li key={s.label} data-done={i <= at || undefined} aria-current={i === at ? 'step' : undefined}><span className="line-dot" /><b>{s.label}</b>{s.when && <small>{s.when}</small>}</li>)}</ol>
    </div>
  );
}
