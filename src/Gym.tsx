// The gym: your split, what's next, and a quick log for today's session (sets, reps and weight per exercise).
import { useMemo, useState } from 'react'
import type { GymDay } from './data'
import { CountUp, Ring, SectionHead } from './ui'
import { gymNextIndex, logWorkout, removeRecord, today, useLife, type SetLog } from './store'

const dayOf = (iso: string) => new Date(iso + 'T00:00:00')
const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d }

export function Gym() {
  const life = useLife()
  const plan = life.gym
  const sessions = useMemo(() => (life.records ?? []).filter(r => r.kind === 'workout').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), [life.records])
  const done = sessions.filter(s => s.status === 'done')
  const days = plan?.days ?? []
  const next = days[gymNextIndex(life)]
  const skipped = (life.routines ?? []).some(r => r.auto === 'workout' && r.skipped?.includes(today()))
  const [open, setOpen] = useState<string | null>(null)
  const thisWeek = done.filter(s => s.date && dayOf(s.date) >= weekStart()).length
  // Streak: weeks in a row (counting back from this one) with at least 3 sessions.
  let streak = 0
  for (let w = 0; w < 52; w++) {
    const a = weekStart(); a.setDate(a.getDate() - 7 * w); const b = new Date(a); b.setDate(b.getDate() + 7)
    const n = done.filter(s => s.date && dayOf(s.date) >= a && dayOf(s.date) < b).length
    if (n >= 3) streak++; else if (w > 0) break
  }
  return (
    <section className="band gym" id="gym">
      <div className="wrap">
        <SectionHead title="Gym" sub={plan?.time ? `Your split, every day at ${plan.time}. The next day glows.` : 'Your split and every session you log.'}
          side={days.length ? <Ring value={thisWeek} max={days.length} label="this week" /> : undefined} />
        {!days.length ? (
          <p className="small">No gym plan yet. Import your Life Quest starter file under Trackers, and your split shows up here with every exercise, set and rep.</p>
        ) : (<>
          <div className="gstat">
            <div><CountUp className="big" n={done.length} /><b>sessions logged</b></div>
            <div><span className="big">{thisWeek}/{days.length}</span><b>this week</b></div>
            <div><CountUp className="big" n={streak} /><b>{streak === 1 ? 'week' : 'weeks'} with 3 or more</b></div>
            {next && <div className="nx"><b>Next up{plan?.time ? ` at ${plan.time}` : ''}</b><span>{next.name} · {next.focus}</span>{skipped && <span className="small">Skipped today, so this moves to tomorrow.</span>}</div>}
          </div>
          <div className="gdays">
            {days.map(d => (
              <article key={d.id} className={`gd rise ${d.id === next?.id ? 'on' : ''}`}>
                {d.id === next?.id && <span className="badge">Next up</span>}
                <h3>{d.name}<span>{d.focus}</span></h3>
                <ul>{d.exercises.map((e, i) => <li key={i}>{e.name}<span>{e.sets ? `${e.sets} × ${e.reps ?? ''}` : e.reps ?? ''}</span></li>)}</ul>
                {open === d.id ? <LogForm day={d} close={() => setOpen(null)} /> : <button className="b" onClick={() => setOpen(d.id)}>Log this session</button>}
              </article>))}
          </div>
        </>)}
        {sessions.length > 0 && <>
          <h3 className="sub">Sessions</h3>
          <ul className="recs">
            {sessions.slice(0, 30).map(s => (
              <li key={s.id}>
                <details>
                  <summary className="rh"><span className="tt"><b>{s.date}</b> · {s.title}</span><span className={`st ${s.status === 'done' ? 'd' : ''}`}>{s.progress}/{s.total}</span></summary>
                  <div className="ed">
                    <ol className="sets">{(s.chapters ?? []).map(c => <li key={c.id} className={c.status === 'skipped' ? 'sk' : ''}>{c.title}{c.note ? <span> · {c.note}</span> : null}{c.status === 'skipped' ? <span> · skipped</span> : null}</li>)}</ol>
                    {s.notes && <p className="small">{s.notes}</p>}
                    <button className="b g sm" onClick={() => { if (confirm(`Remove the ${s.date} session?`)) removeRecord(s.id) }}>Remove</button>
                  </div>
                </details>
              </li>))}
          </ul>
        </>}
      </div>
    </section>
  )
}

function LogForm({ day, close }: { day: GymDay; close: () => void }) {
  const life = useLife()
  const [date, setDate] = useState(today())
  // Start each weight from the last time you did that exercise.
  const lastW = (name: string) => {
    for (const r of [...(life.records ?? [])].filter(x => x.kind === 'workout').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))) {
      const c = r.chapters?.find(x => x.title === name && x.status !== 'skipped'); const m = c?.note?.match(/(\d+(?:\.\d+)?\s*(?:kg|lb|lbs))/i); if (m) return m[1]
    }
    return ''
  }
  const [rows, setRows] = useState<SetLog[]>(() => day.exercises.map(e => ({ name: e.name, sets: e.sets, reps: e.reps, done: true, weight: lastW(e.name), note: '' })))
  const [note, setNote] = useState('')
  const set = (i: number, p: Partial<SetLog>) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...p } : r))
  return (
    <form className="glog" onSubmit={e => { e.preventDefault(); logWorkout(day, date, rows.map(r => ({ ...r, weight: r.weight && /^\d+(\.\d+)?$/.test(r.weight.trim()) ? r.weight.trim() + ' kg' : r.weight })), note); close() }}>
      <label>Date <input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} required /></label>
      {rows.map((r, i) => (
        <div key={i} className="gr">
          <label className="ck"><input type="checkbox" checked={r.done} onChange={e => set(i, { done: e.target.checked })} /> {r.name}</label>
          <input aria-label={`${r.name} sets and reps`} value={`${r.sets ?? ''}${r.sets ? 'x' : ''}${r.reps ?? ''}`} onChange={e => { const m = e.target.value.match(/^(\d+)\s*[x×]\s*(.*)$/i); set(i, m ? { sets: +m[1], reps: m[2] } : { sets: undefined, reps: e.target.value }) }} />
          <input aria-label={`${r.name} weight`} placeholder="weight" value={r.weight ?? ''} onChange={e => set(i, { weight: e.target.value })} />
        </div>))}
      <label>How it went <input value={note} onChange={e => setNote(e.target.value)} placeholder="optional" /></label>
      <div className="row"><button className="b">Save session</button><button type="button" className="b g" onClick={close}>Cancel</button></div>
    </form>
  )
}
