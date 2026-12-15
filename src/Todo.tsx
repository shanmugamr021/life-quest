// The to-do list: recurring goals (daily, weekly, monthly) and one-time to-dos with a due date.
// Tick a day when you do it; meeting the target earns its stat +1.
import { useState } from 'react'
import { CONF_STAT, CONFIDANTS, STATS, type Per, type Routine, type StatId } from './data'
import { period, removeRoutine, routineCount, routineDays, saveRoutine, tickRoutine, today, useLife } from './store'

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const SPAN: Record<Per, string> = { day: 'today', week: 'this week', month: 'this month', once: '' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Wed 16 Dec" for a YYYY-MM-DD date. */
export const dueLabel = (d: string) => { const x = new Date(d + 'T00:00:00'); return `${DN[(x.getDay() + 6) % 7]} ${x.getDate()} ${MON[x.getMonth()]}` }

export function Todo() {
  const life = useLife()
  const list = life.routines ?? []
  const t = today()
  const week = period('week', t).from
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week + 'T00:00:00'); d.setDate(d.getDate() + i); return ymd(d) })
  const [edit, setEdit] = useState<Routine | 'new' | null>(null)
  const rows = list.filter(r => r.per !== 'once').map(r => {
    const n = routineCount(life, r, t)
    const done = routineDays(life, r)
    const left = Math.max(0, r.target - n)
    const daysLeft = r.per === 'day' ? 1 : Math.round((new Date(period(r.per, t).to + 'T00:00:00').getTime() - new Date(t + 'T00:00:00').getTime()) / 864e5)
    return { r, n, done, met: n >= r.target, today: done.has(t), behind: left > daysLeft }
  }).sort((a, b) => Number(a.met) - Number(b.met) || Number(a.today) - Number(b.today))
  const once = list.filter(r => r.per === 'once').map(r => {
    const done = [...routineDays(life, r)].sort()
    return { r, doneOn: done[done.length - 1], late: !done.length && !!r.due && r.due < t }
  }).sort((a, b) => Number(!!a.doneOn) - Number(!!b.doneOn) || (a.r.due ?? '9999').localeCompare(b.r.due ?? '9999'))
  const met = rows.filter(x => x.met).length
  const open = once.filter(x => !x.doneOn).length
  return (
    <section className="band todo" id="todo">
      <div className="wrap">
        <h2>To-do</h2>
        {list.length ? <p className="small">{rows.length ? `${met} of ${rows.length} targets met. ` : ''}{once.length ? `${open} one-time ${open === 1 ? 'to-do' : 'to-dos'} left. ` : ''}Tick a day when you've done it; tap a past day to fix it.</p>
          : <p className="small">No to-do items yet. Import your Life Quest starter file under Trackers, or add one here.</p>}
        <ul className="tdl">
          {rows.map(({ r, n, done, met, today: did, behind }) => (
            <li key={r.id} className={met ? 'met' : behind ? 'late' : ''}>
              <button className={`tk ${did ? 'on' : ''}`} aria-pressed={did} aria-label={`${r.title} done today`} onClick={() => tickRoutine(r.id, t, !did)}>{did ? '✓' : ''}</button>
              <div className="tx">
                <b>{r.title}</b>
                <span className="small">{n}/{r.target} {SPAN[r.per]}{r.time ? ` · ${r.time}` : ''} · {CONFIDANTS.find(c => c.id === r.conf)?.name} · {STATS.find(s => s.id === r.stat)?.name}{r.auto ? ` · ${r.auto === 'workout' ? 'gym sessions' : 'attended events'} count` : ''}{behind ? ' · behind' : ''}</span>
                <div className="wk">{days.map((d, i) => <button key={d} disabled={d > t} className={done.has(d) ? 'on' : ''} aria-pressed={done.has(d)} aria-label={`${r.title} ${DN[i]} ${d}`} onClick={() => tickRoutine(r.id, d, !r.done.includes(d))}>{DN[i][0]}</button>)}</div>
              </div>
              <button className="b g sm" onClick={() => setEdit(r)}>Edit</button>
            </li>))}
        </ul>
        {once.length > 0 && <>
          <h3>One-time</h3>
          <ul className="tdl once">
            {once.map(({ r, doneOn, late }) => (
              <li key={r.id} className={doneOn ? 'met' : late ? 'late' : ''}>
                <button className={`tk ${doneOn ? 'on' : ''}`} aria-pressed={!!doneOn} aria-label={`${r.title} done`} onClick={() => tickRoutine(r.id, doneOn ?? t, !doneOn)}>{doneOn ? '✓' : ''}</button>
                <div className="tx">
                  <b>{r.title}</b>
                  <span className="small">{doneOn ? `Done ${dueLabel(doneOn)}` : r.due ? `Due ${dueLabel(r.due)}` : 'No date'}{r.time ? ` · ${r.time}` : ''}{late ? ' · overdue' : ''} · {CONFIDANTS.find(c => c.id === r.conf)?.name} · {STATS.find(s => s.id === r.stat)?.name}</span>
                </div>
                <button className="b g sm" onClick={() => setEdit(r)}>Edit</button>
              </li>))}
          </ul>
        </>}
        {edit ? <RoutineForm r={edit === 'new' ? undefined : edit} close={() => setEdit(null)} /> : <button className="b" onClick={() => setEdit('new')}>Add a to-do</button>}
      </div>
    </section>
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
  return (
    <form className="ed tdf" onSubmit={e => { e.preventDefault(); if (!title.trim()) return; saveRoutine({ id: r?.id, title: title.trim(), conf, stat, per, target: per === 'once' ? 1 : target, time: time.trim() || undefined, due: per === 'once' && due ? due : undefined, auto: r?.auto }); close() }}>
      <label>What <input value={title} onChange={e => setTitle(e.target.value)} required /></label>
      <div className="row">
        <label>Per <select value={per} onChange={e => setPer(e.target.value as Per)}><option value="day">day</option><option value="week">week</option><option value="month">month</option><option value="once">one time</option></select></label>
        {per === 'once' ? <label>Due <input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
          : <label>How many <input type="number" min={1} max={31} value={target} onChange={e => setTarget(Math.max(1, +e.target.value || 1))} /></label>}
        <label>When <input value={time} onChange={e => setTime(e.target.value)} placeholder="optional, like 9 PM" /></label>
      </div>
      <div className="row">
        <label>Channel <select value={conf} onChange={e => { setConf(e.target.value); if (!r) setStat(CONF_STAT[e.target.value] ?? stat) }}>{CONFIDANTS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Stat <select value={stat} onChange={e => setStat(e.target.value as StatId)}>{STATS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </div>
      <div className="row">
        <button className="b">Save</button><button type="button" className="b g" onClick={close}>Cancel</button>
        {r && <button type="button" className="b g" onClick={() => { if (confirm(`Remove ${r.title} from your to-do list?`)) { removeRoutine(r.id); close() } }}>Remove</button>}
      </div>
    </form>
  )
}
