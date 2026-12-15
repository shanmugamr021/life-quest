// The to-do list: recurring goals (daily, weekly, monthly) and one-time to-dos with a due date.
// Tick a day when you do it; meeting the target earns its stat +1.
import { useState } from 'react'
import { Ring, SectionHead } from './ui'
import { BLOCK, guideFor, hm, type GuideItem } from './Guide'
import { chatOf } from './StoryTodo'
import { CONF_STAT, CONFIDANTS, STATS, plannedOn, timeOfDay, timeSpan, WEEKDAYS, type Per, type Prio, type Routine, type StatId } from './data'
import { nextScene, bedDate, logSleep, nextDay, period, postponeRoutine, removeRoutine, routineCount, routineDays, saveRoutine, skipRoutine, sleptMinutes, tickRoutine, today, useLife } from './store'

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const SPAN: Record<Per, string> = { day: 'today', week: 'this week', month: 'this month', once: '' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "6:05 AM" for "06:05". */
export const clock = (t: string) => { const h = +t.slice(0, 2), m = t.slice(3, 5); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}` }
/** "Wed 16 Dec" for a YYYY-MM-DD date. */
export const dueLabel = (d: string) => { const x = new Date(d + 'T00:00:00'); return `${DN[(x.getDay() + 6) % 7]} ${x.getDate()} ${MON[x.getMonth()]}` }

const PR: Record<Prio, number> = { high: 0, medium: 1, low: 2 }
/** Earlier time first (no time goes last), then higher priority. */
const byTime = (a: Routine, b: Routine) => (timeOfDay(a.time) ?? 1e4) - (timeOfDay(b.time) ?? 1e4) || PR[a.prio ?? 'medium'] - PR[b.prio ?? 'medium']
const Pri = ({ p }: { p?: Prio }) => p ? <span className={`pri ${p}`}>{p}</span> : null

type Row = { r: Routine; n: number; done: Set<string>; met: boolean; today: boolean; skip: boolean; behind: boolean }

/** One to-do: tick, what and when, the week's days for a recurring one, and skip, tomorrow and edit. */
function Item({ x, t, days, edit, slot, clash }: { x: Row; t: string; days: string[]; edit: (r: Routine) => void; slot?: string; clash?: string }) {
  const { r, n, done, met, today: did, skip, behind } = x
  const once = r.per === 'once'
  const doneOn = once ? [...done].sort().pop() : undefined
  const late = once && !doneOn && !!r.due && r.due < t
  const meta = once
    ? [doneOn ? `Done ${dueLabel(doneOn)}` : r.due ? `Due ${dueLabel(r.due)}` : 'No date', r.time || r.mins ? timeSpan(r.time, r.mins) : '', late ? 'overdue' : '']
    : [`${n}/${r.target} ${SPAN[r.per]}`, r.time || r.mins ? timeSpan(r.time, r.mins) : '', r.days?.length && r.days.length < 7 ? r.days.map(d => WEEKDAYS[d]).join(', ') : '']
  const tail = [CONFIDANTS.find(c => c.id === r.conf)?.name, STATS.find(s => s.id === r.stat)?.name, r.auto ? `${r.auto === 'workout' ? 'gym sessions' : 'attended events'} count` : '',
    clash ? `clashes with ${clash}` : '', !once && skip ? (r.auto === 'workout' ? 'skipped today, this workout moves to tomorrow' : 'skipped today') : !once && behind ? 'behind' : '']
  const on = once ? !!doneOn : did
  const life = useLife()
  const scene = !once && r.conf === 'write' && !did ? nextScene(life) : undefined
  return (
    <li className={`rise ${(once ? doneOn : met || did) ? 'met' : skip ? 'skip' : late || behind ? 'late' : ''} ${clash ? 'clash' : ''} ${(r.mins ?? 0) >= BLOCK ? 'block' : ''}`}>
      <button className={`tk ${on ? 'on' : ''}`} aria-pressed={on} aria-label={once ? `${r.title} done` : `${r.title} done today`} onClick={() => once ? tickRoutine(r.id, doneOn ?? t, !doneOn) : tickRoutine(r.id, t, !did)}>{on ? '✓' : ''}</button>
      <div className="tx">
        {slot && <span className="gt">{slot}</span>}
        <b>{r.title} <Pri p={r.prio} /></b>
        <span className="small">{[...meta, ...tail].filter(Boolean).join(' · ')}</span>
        {scene && <span className="nxs">Next scene, {scene.rec.title} ({scene.n + 1} of {scene.of}): <b>{scene.item.title}</b> <a className="b sm" href={chatOf(scene.rec.chat)} target="_blank" rel="noopener noreferrer">Play in story chat</a></span>}
        {!once && <div className="wk">{days.map((d, i) => <button key={d} disabled={d > t} className={done.has(d) ? 'on' : ''} aria-pressed={done.has(d)} aria-label={`${r.title} ${DN[i]} ${d}`} onClick={() => tickRoutine(r.id, d, !r.done.includes(d))}>{DN[i][0]}</button>)}</div>}
      </div>
      <div className="acts">
        {!once && !did && <button className="b g sm" aria-pressed={skip} onClick={() => skipRoutine(r.id, t, !skip)}>{skip ? 'Undo skip' : 'Skip today'}</button>}
        {once && !doneOn && r.due !== nextDay(t) && <button className="b g sm" aria-label={`Move ${r.title} to tomorrow`} onClick={() => postponeRoutine(r.id)}>Tomorrow</button>}
        <button className="b g sm" onClick={() => edit(r)}>Edit</button>
      </div>
    </li>
  )
}

export function Todo() {
  const life = useLife()
  const list = life.routines ?? []
  const t = today()
  const week = period('week', t).from
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week + 'T00:00:00'); d.setDate(d.getDate() + i); return ymd(d) })
  const [edit, setEdit] = useState<Routine | 'new' | null>(null)
  const rowOf = (r: Routine): Row => {
    const n = routineCount(life, r, t)
    const done = routineDays(life, r)
    const left = Math.max(0, r.target - n)
    const daysLeft = r.per === 'day' || r.per === 'once' ? 1 : Math.round((new Date(period(r.per, t).to + 'T00:00:00').getTime() - new Date(t + 'T00:00:00').getTime()) / 864e5)
    return { r, n, done, met: n >= r.target, today: done.has(t), skip: !!r.skipped?.includes(t), behind: left > daysLeft }
  }
  // Today: one list in time order, with free time and clashes, so each to-do shows once on the page.
  const g = guideFor(life, t)
  const onToday = new Set(g.items.map(i => i.r.id))
  const timeline: ({ k: 'item'; i: GuideItem } | { k: 'free'; s: number; e: number })[] = []
  let f = 0
  for (const i of g.items) {
    while (f < g.free.length && i.start !== null && g.free[f][1] <= i.start) { timeline.push({ k: 'free', s: g.free[f][0], e: g.free[f][1] }); f++ }
    timeline.push({ k: 'item', i })
  }
  const todayDone = g.items.filter(i => i.done).length
  const rows = list.filter(r => r.per !== 'once').map(rowOf).sort((a, b) => Number(a.met) - Number(b.met) || Number(a.today) - Number(b.today) || byTime(a.r, b.r))
  const once = list.filter(r => r.per === 'once').map(r => {
    const done = [...routineDays(life, r)].sort()
    return { r, doneOn: done[done.length - 1], late: !done.length && !!r.due && r.due < t }
  })
  const met = rows.filter(x => x.met).length
  const open = once.filter(x => !x.doneOn).length
  const late = once.filter(x => x.late).length
  const otherOnce = once.filter(x => !onToday.has(x.r.id)).sort((a, b) => Number(!!a.doneOn) - Number(!!b.doneOn) || (a.r.due ?? '9999').localeCompare(b.r.due ?? '9999')).map(x => rowOf(x.r))
  const rest = rows.filter(x => x.r.per === 'day' && !plannedOn(x.r, t))
  const groups: [string, string, Row[]][] = [['This week', 'not on today\'s list', rows.filter(x => x.r.per === 'week' && !onToday.has(x.r.id))], ['This month', 'not on today\'s list', rows.filter(x => x.r.per === 'month' && !onToday.has(x.r.id))]]
  const open1 = (r: Routine) => setEdit(r)
  return (
    <section className="band todo" id="todo">
      <div className="wrap">
        <SectionHead title="To-do" sub={list.length ? "Today runs in time order with your free time. Tick when it's done; tap a past day to fix it." : 'No to-do items yet. Import your Life Quest starter file under Trackers, or add one here.'}
          side={g.items.length ? <Ring value={todayDone} max={g.items.length} label="today" /> : undefined}
          figs={list.length ? [{ label: 'targets met', n: met, of: rows.length }, { label: 'one-time left', n: open }, ...(late ? [{ label: 'overdue', n: late, tone: 'warn' as const }] : [])] : []} />
        <Sleep />
        {g.items.length > 0 && <div className="grp" id="guide">
          <h3 className="gh">Today · {g.day}<span>{todayDone}/{g.items.length} done</span></h3>
          <ul className="tdl day">
            {timeline.map((x, n) => x.k === 'free'
              ? <li key={`f${n}`} className="free"><span className="gt">{hm(x.s)} – {hm(x.e)}</span><span>Free time · {Math.round((x.e - x.s) / 5) * 5} min</span></li>
              : <Item key={x.i.r.id} x={rowOf(x.i.r)} t={t} days={days} edit={open1} clash={x.i.clash} slot={x.i.start === null ? 'Any time' : timeSpan(x.i.r.time, x.i.r.mins).replace(/ · \d+ min$/, '')} />)}
          </ul>
          {g.flexible.length > 0 && <p className="small">Fit in when you have free time: {g.flexible.map(r => `${r.title} (${routineCount(life, r, t)}/${r.target} this ${r.per})`).join(', ')}.</p>}
          {rest.length > 0 && <p className="small">Not planned today: {rest.map(x => x.r.title).join(', ')}.</p>}
        </div>}
        {groups.filter(([, , g]) => g.length).map(([name, note, g]) => <div key={name} className="grp">
          <h3 className="gh">{name}<span>{g.filter(x => x.met).length}/{g.length} met · {note}</span></h3>
          <ul className="tdl">{g.map(x => <Item key={x.r.id} x={x} t={t} days={days} edit={open1} />)}</ul>
        </div>)}
        {otherOnce.length > 0 && <>
          <h3 className="gh">One-time<span>{open} left{late ? `, ${late} overdue` : ''}</span></h3>
          <ul className="tdl once">{otherOnce.map(x => <Item key={x.r.id} x={x} t={t} days={days} edit={open1} />)}</ul>
        </>}
        {edit ? <RoutineForm r={edit === 'new' ? undefined : edit} close={() => setEdit(null)} /> : <button className="b" onClick={() => setEdit('new')}>Add a to-do</button>}
      </div>
    </section>
  )
}

/** Two buttons for the day: when you got up and when you went to bed, with last night's sleep. */
function Sleep() {
  const life = useLife()
  const t = today()
  const wake = life.sleep?.[t]?.wake
  const bed = life.sleep?.[bedDate()]?.bed
  const slept = sleptMinutes(life, t)
  const [fix, setFix] = useState(false)
  const [date, setDate] = useState(t)
  const [w, setW] = useState('')
  const [b, setB] = useState('')
  return (
    <div className="sleep">
      {wake ? <span className="tag">Up at {clock(wake)}</span> : <button className="b" onClick={() => logSleep('wake')}>I'm up</button>}
      {bed ? <span className="tag">Bed at {clock(bed)}</span> : <button className="b blk" onClick={() => logSleep('bed')}>Going to bed</button>}
      {slept !== null && <span className="small">Slept {Math.floor(slept / 60)}h {slept % 60}m last night</span>}
      <button className="b g sm" aria-expanded={fix} onClick={() => { setFix(!fix); setDate(t); setW(life.sleep?.[t]?.wake ?? ''); setB(life.sleep?.[t]?.bed ?? '') }}>Fix a time</button>
      {fix && <form className="row fix" onSubmit={e => { e.preventDefault(); if (w) logSleep('wake', { date, time: w }); if (b) logSleep('bed', { date, time: b }); setFix(false) }}>
        <label>Date <input type="date" value={date} onChange={e => { setDate(e.target.value); setW(life.sleep?.[e.target.value]?.wake ?? ''); setB(life.sleep?.[e.target.value]?.bed ?? '') }} /></label>
        <label>Woke up <input type="time" value={w} onChange={e => setW(e.target.value)} /></label>
        <label>Went to bed that night <input type="time" value={b} onChange={e => setB(e.target.value)} /></label>
        <button className="b">Save</button>
      </form>}
    </div>
  )
}

function RoutineForm({ r, close }: { r?: Routine; close: () => void }) {
  const [title, setTitle] = useState(r?.title ?? '')
  const [conf, setConf] = useState(r?.conf ?? 'self')
  const [stat, setStat] = useState<StatId>(r?.stat ?? CONF_STAT[r?.conf ?? 'self'])
  const [per, setPer] = useState<Per>(r?.per ?? 'week')
  const [target, setTarget] = useState(r?.target ?? 3)
  const [time, setTime] = useState(r?.time ?? '')
  const [due, setDue] = useState(r?.due ?? '')
  const [prio, setPrio] = useState<Prio | ''>(r?.prio ?? '')
  const [mins, setMins] = useState(r?.mins?.toString() ?? '')
  return (
    <form className="ed tdf" onSubmit={e => { e.preventDefault(); if (!title.trim()) return; saveRoutine({ id: r?.id, title: title.trim(), conf, stat, per, target: per === 'once' ? 1 : target, time: time.trim() || undefined, prio: prio || undefined, mins: +mins > 0 ? Math.round(+mins) : undefined, due: per === 'once' && due ? due : undefined, auto: r?.auto }); close() }}>
      <label>What <input value={title} onChange={e => setTitle(e.target.value)} required /></label>
      <div className="row">
        <label>Per <select value={per} onChange={e => setPer(e.target.value as Per)}><option value="day">day</option><option value="week">week</option><option value="month">month</option><option value="once">one time</option></select></label>
        {per === 'once' ? <label>Due <input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
          : <label>How many <input type="number" min={1} max={31} value={target} onChange={e => setTarget(Math.max(1, +e.target.value || 1))} /></label>}
        <label>When <input value={time} onChange={e => setTime(e.target.value)} placeholder="optional, like 9 PM" /></label>
        <label>How long (min) <input type="number" min={1} max={600} value={mins} onChange={e => setMins(e.target.value)} placeholder="optional" /></label>
        <label>Priority <select value={prio} onChange={e => setPrio(e.target.value as Prio | '')}><option value="">none</option><option value="high">high</option><option value="medium">medium</option><option value="low">low</option></select></label>
      </div>
      <div className="row">
        <label>Life area <select value={conf} onChange={e => { setConf(e.target.value); if (!r) setStat(CONF_STAT[e.target.value] ?? stat) }}>{CONFIDANTS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Stat <select value={stat} onChange={e => setStat(e.target.value as StatId)}>{STATS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </div>
      <div className="row">
        <button className="b">Save</button><button type="button" className="b g" onClick={close}>Cancel</button>
        {r && <button type="button" className="b g" onClick={() => { if (confirm(`Remove ${r.title} from your to-do list?`)) { removeRoutine(r.id); close() } }}>Remove</button>}
      </div>
    </form>
  )
}
