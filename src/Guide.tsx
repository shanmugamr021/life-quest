// Today's plan (shown as the Today list on the To-do page): the day's planned to-dos in time order, with free time between them and anything that clashes,
// like a walkthrough that says which activity goes on which day so the whole week gets done.
import { plannedOn, timeOfDay, weekday, WEEKDAYS, type Life, type Routine } from './data'
import { routineCount, routineDays } from './store'

const PR = { high: 0, medium: 1, low: 2 } as const
export interface GuideItem { r: Routine; start: number | null; end: number | null; done: boolean; skip: boolean; clash?: string }
export const BLOCK = 240 // a to-do this long (like work) is a block that others sit inside, not a clash

export const hm = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

export function guideFor(life: Life, date: string) {
  const rts = life.routines ?? []
  const items: GuideItem[] = rts.filter(r => plannedOn(r, date) && !(r.per !== 'day' && r.per !== 'once' && routineCount(life, r, date) >= r.target && !routineDays(life, r).has(date)))
    .map(r => { const start = timeOfDay(r.time); return { r, start, end: start === null ? null : start + (r.mins ?? 0), done: routineDays(life, r).has(date), skip: !!r.skipped?.includes(date) } })
    .sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4) || PR[a.r.prio ?? 'medium'] - PR[b.r.prio ?? 'medium'] || (b.r.mins ?? 0) - (a.r.mins ?? 0))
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
