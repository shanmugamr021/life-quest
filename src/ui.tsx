// Shared pieces for every section: a header with live figures, numbers that count up, rings and a radar chart.
import { useEffect, useRef, useState, type ReactNode } from 'react'

export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const still = () => import.meta.env.MODE === 'test' || reduced() || typeof requestAnimationFrame !== 'function'

/** A number that counts up to its value when it first shows, and glides when it changes. */
export function CountUp({ n, suffix = '', className }: { n: number; suffix?: string; className?: string }) {
  const [v, setV] = useState(() => (still() ? n : 0))
  const from = useRef(v)
  useEffect(() => {
    if (still()) { setV(n); return }
    const a = from.current, t0 = performance.now(), dur = Math.min(900, 300 + Math.abs(n - a) * 25)
    let id = 0
    const step = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / dur)), x = Math.round(a + (n - a) * (1 - Math.pow(1 - p, 3)))
      from.current = x; setV(x)
      if (p < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [n])
  return <span className={className}>{v}{suffix}</span>
}

export type Fig = { label: string; n: number; of?: number; suffix?: string; tone?: 'warn' | 'good' }

/** A ring that fills to value/max, with the count in the middle. */
export function Ring({ value, max, label, size = 104 }: { value: number; max: number; label: string; size?: number }) {
  const r = 42, c = 2 * Math.PI * r
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} of ${max}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="rt" cx="50" cy="50" r={r} />
        <circle className="rf" cx="50" cy="50" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ '--c': c } as React.CSSProperties} />
      </svg>
      <div className="rv"><b>{value}<small>/{max}</small></b><span>{label}</span></div>
    </div>
  )
}

/** The section title, a line under it, and its key figures at a glance. */
export function SectionHead({ title, sub, figs = [], side }: { title: string; sub?: ReactNode; figs?: Fig[]; side?: ReactNode }) {
  return (
    <header className="sh">
      <div className="sht">
        <h2>{title}</h2>
        {sub && <p className="shs">{sub}</p>}
      </div>
      {(figs.length > 0 || side) && (
        <div className="figs">
          {side}
          {figs.map(f => (
            <div key={f.label} className={`fig ${f.tone ?? ''}`}>
              <b><CountUp n={f.n} suffix={f.suffix} />{f.of !== undefined && <small>/{f.of}</small>}</b>
              <span>{f.label}</span>
            </div>))}
        </div>)}
    </header>
  )
}

/** A five-point radar: each stat's rank (with points toward the next) out of 5. */
export function Radar({ axes }: { axes: { name: string; v: number }[] }) {
  const R = 112, cx = 150, cy = 138
  const pt = (i: number, f: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length
    return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f] as const
  }
  const poly = (f: (i: number) => number) => axes.map((_, i) => pt(i, f(i)).join(',')).join(' ')
  return (
    <svg className="radar" viewBox="-34 0 368 276" role="img" aria-label={axes.map(a => `${a.name} ${a.v.toFixed(1)} of 5`).join(', ')}>
      {[1, 2, 3, 4, 5].map(k => <polygon key={k} className="rg" points={poly(() => k / 5)} />)}
      {axes.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} className="ra" x1={cx} y1={cy} x2={x} y2={y} /> })}
      <polygon className="rp" points={poly(i => Math.max(0.04, axes[i].v / 5))} />
      {axes.map((a, i) => { const [x, y] = pt(i, Math.max(0.04, a.v / 5)); return <circle key={a.name} className="rd" cx={x} cy={y} r="5" /> })}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1.17)
        return <text key={a.name} x={x} y={y} textAnchor={Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end'} dominantBaseline="middle">{a.name}</text>
      })}
    </svg>
  )
}
