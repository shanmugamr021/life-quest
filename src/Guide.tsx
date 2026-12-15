// Today's guide: the day's planned to-dos in time order, with free time between them and anything that clashes,
// like a walkthrough that says which activity goes on which day so the whole week gets done.
import { plannedOn, timeOfDay, timeSpan, weekday, WEEKDAYS, type Life, type Routine } from './data'
import { routineCount, routineDays, tickRoutine } from './store'

export interface GuideItem { r: Routine; start: number | null; end: number | null; done: boolean; skip: boolean; clash?: string }
const BLOCK = 240 // a to-do this long (like work) is a block that others sit inside, not a clash

const hm = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

export function guideFor(life: Life, date: string) {
  const rts = life.routines ?? []
  const items: GuideItem[] = rts.filter(r => plannedOn(r, date) && !(r.per !== 'day' && r.per !== 'once' && routineCount(life, r, date) >= r.target && !routineDays(life, r).has(date)))
    .map(r => { const start = timeOfDay(r.time); return { r, start, end: start === null ? null : start + (r.mins ?? 0), done: routineDays(life, r).has(date), skip: !!r.skipped?.includes(date) } })
    .sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4) || (b.r.mins ?? 0) - (a.r.mins ?? 0))
  const timed = items.filter(i => i.start !== null && !i.skip)
  for (const a of timed) for (const b of timed) {
    if (a === b || a.clash || (a.r.mins ?? 0) <= 5 || (b.r.mins ?? 0) <= 5 || (a.r.mins ?? 0) >= BLOCK || (b.r.mins ?? 0) >= BLOCK) continue
    if (a.start! < b.end! && b.start! < a.end!) a.clash = b.r.title
  }
  // free time: gaps of 30 minutes or more between the first start and the last end
  const busy = timed.map(i => [i.start!, Math.max(i.end!, i.start! + 1)] as [number, number]).sort((a, b) => a[0] - b[0])
  const free: [number, number][] = []
  let till = busy[0]?.[1] ?? 0
  for (const [s, e] of busy.slice(1)) { if (s - till >= 30) free.push([till, s]); till = Math.max(till, e) }
  const flexible = rts.filter(r => r.per !== 'once' && r.per !== 'day' && !r.days?.length && routineCount(life, r, date) < r.target)
  return { items, free, flexible, day: WEEKDAYS[weekday(date)] }
}

export function Guide({ life, date }: { life: Life; date: string }) {
  const { items, free, flexible, day } = guideFor(life, date)
  if (!items.length) return null
  const rows: ({ kind: 'item'; i: GuideItem } | { kind: 'free'; s: number; e: number })[] = []
  let f = 0
  for (const i of items) {
    while (f < free.length && i.start !== null && free[f][0] <= i.start && free[f][1] <= i.start) { rows.push({ kind: 'free', s: free[f][0], e: free[f][1] }); f++ }
    rows.push({ kind: 'item', i })
  }
  const done = items.filter(i => i.done).length
  return (
    <div className="guide" id="guide">
      <h3 className="gh">Today's guide · {day}<span>{done}/{items.length} done</span></h3>
      <ol className="gl">
        {rows.map((x, n) => x.kind === 'free'
          ? <li key={`f${n}`} className="free"><span className="gt">{hm(x.s)} – {hm(x.e)}</span><span>Free time · {Math.round((x.e - x.s) / 5) * 5} min</span></li>
          : <li key={x.i.r.id} className={`${x.i.done ? 'met' : ''} ${x.i.skip ? 'skip' : ''} ${x.i.clash ? 'clash' : ''} ${(x.i.r.mins ?? 0) >= BLOCK ? 'block' : ''}`}>
              <span className="gt">{x.i.start === null ? 'Any time' : timeSpan(x.i.r.time, x.i.r.mins).replace(/ · \d+ min$/, '')}</span>
              <span className="gn"><b>{x.i.r.title}</b>{x.i.r.prio && <span className={`pri ${x.i.r.prio}`}>{x.i.r.prio}</span>}
                <span className="small">{[x.i.r.mins ? `${x.i.r.mins} min` : '', x.i.skip ? 'skipped' : '', x.i.clash ? `clashes with ${x.i.clash}` : ''].filter(Boolean).join(' · ')}</span></span>
              {!x.i.skip && <button className={`tk ${x.i.done ? 'on' : ''}`} aria-pressed={x.i.done} aria-label={`${x.i.r.title} done (guide)`} onClick={() => tickRoutine(x.i.r.id, date, !x.i.done)}>{x.i.done ? '✓' : ''}</button>}
            </li>)}
      </ol>
      {flexible.length > 0 && <p className="small">Fit in when you have free time: {flexible.map(r => `${r.title} (${routineCount(life, r, date)}/${r.target} this ${r.per})`).join(', ')}.</p>}
    </div>
  )
}
