import { useEffect, useState, type FormEvent } from 'react'
import { clientIdIsBuiltIn, getClientId, setClientId, signInWithGoogle, signOut, useUser } from './auth/auth'
import { CONFIDANTS, STATS, type Entry, type RecKind, type StatId } from './data'
import { Gym } from './Gym'
import { Todo } from './Todo'
import { Overview } from './Overview'
import { importText, Records } from './Records'
import { isDemo } from './demo'
import { clearImport, decodeImport, describeImport, pendingImport } from './linkImport'
import { gymAhead, addAgenda, addObjective, canUndo, completion, confRank, logActivity, removeAgenda, removeObjective, statPoint, toggleObjective, undo, useLife } from './store'
import { folderUrl, isSyncing, resumeSync, useSyncState } from './sync/driveSync'
import { getApiKey, linkJournal, refreshJournal, setApiKey, useJournal } from './sync/journal'

const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }

export default function App() {
  const user = useUser()
  return user ? <Dashboard /> : <Login />
}

function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const clientId = getClientId()
  const [waiting, setWaiting] = useState('')
  useEffect(() => { const d = pendingImport(); if (d) decodeImport(d).then(t => setWaiting(describeImport(t))).catch(() => setWaiting('a file')) }, [])
  async function go() {
    setBusy(true); setError('')
    try { await signInWithGoogle() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return (
    <main className="login">
      <div className="login-card">
        <h1>Life Quest</h1>
        <p>Your 100% completion walkthrough. Sign in with Google: your records are saved to a Life Quest folder in your Google Drive, so they follow you to every device.</p>
        {waiting && <p className="linkimp">An import is waiting: {waiting}. Sign in, then press Import.</p>}
        {clientId ? (
          <>
            <button className="b" disabled={busy} onClick={go}>{busy ? 'Waiting for Google…' : 'Sign in with Google'}</button>
            <p className="small">In the Google window press Continue, then tick the Google Drive box and press Continue again.</p>
          </>
        ) : (
          <div className="stack">
            <label htmlFor="cid" className="small">Google sign-in isn't set up yet. Paste your Google OAuth client ID (the same one Interview Quest uses).</label>
            <input id="cid" value={draft} placeholder="1234-abc.apps.googleusercontent.com" onChange={e => setDraft(e.target.value)} />
            <button className="b" disabled={!draft.trim()} onClick={() => setClientId(draft)}>Save and continue</button>
          </div>
        )}
        {error && <p className="err">{error}</p>}
        {clientId && !clientIdIsBuiltIn() && <button className="b g" onClick={() => setClientId('')}>Change client ID</button>}
      </div>
    </main>
  )
}

/** Asks once before importing what an import link brought, then says what happened. */
function LinkImport() {
  const [text, setText] = useState('')
  const [what, setWhat] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const data = pendingImport()
    if (!data) return
    decodeImport(data).then(t => { setText(t); setWhat(describeImport(t)) })
      .catch(() => { clearImport(); setMsg("That import link didn't open: it may have been cut short. Ask for it again.") })
  }, [])
  if (!text && !msg) return null
  return (
    <div className="linkimp" role="status">
      {msg ? <><p>{msg}</p><button className="b g sm" onClick={() => setMsg('')}>Close</button></>
        : <>
          <p>This link brings {what}. Import it into your Life Quest? Records already here are updated, not doubled.</p>
          <div className="row">
            <button className="b" onClick={() => { let m: string; try { m = importText(text, 'import link') } catch (e) { m = `Couldn't import it: ${(e as Error).message}` } clearImport(); setText(''); setMsg(m) }}>Import</button>
            <button className="b g" onClick={() => { clearImport(); setText('') }}>Not now</button>
          </div>
        </>}
    </div>
  )
}

function useAutoResume() {
  useEffect(() => {
    if (isSyncing() || isDemo()) return
    const cleanup = () => { window.removeEventListener('pointerdown', resume, true); window.removeEventListener('keydown', resume, true) }
    function resume() { cleanup(); if (!isSyncing()) resumeSync('auto').catch(() => { /* quiet */ }) }
    window.addEventListener('pointerdown', resume, true)
    window.addEventListener('keydown', resume, true)
    return cleanup
  }, [])
}

function SyncBar() {
  const s = useSyncState()
  const user = useUser()
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t) }, [])
  const ago = s.lastAt ? Math.max(0, Math.round((Date.now() - s.lastAt) / 60000)) : null
  return (
    <div className="sync">
      <span className="who">{user?.name}</span>
      {isDemo() ? <span>Demo with made-up data. Nothing is saved to Drive.</span> : <>
      {s.syncing ? <span>Saved to Drive{ago !== null ? (ago < 1 ? ' just now' : ` ${ago} min ago`) : ''}</span>
        : s.connecting ? <span>Connecting to Drive…</span>
        : <span>{s.error ? s.error : 'Saved on this device. Tap anywhere to reconnect Drive.'}</span>}
      {!s.syncing && !s.connecting && <button className="b sm" onClick={() => resumeSync(s.error ? 'consent' : 'reconnect').catch(() => {})}>{s.error ? 'Retry' : 'Reconnect'}</button>}
      {s.folderId && <a href={folderUrl(s.folderId)} target="_blank" rel="noreferrer">Drive folder</a>}</>}
      <button className="b g sm" onClick={signOut}>{isDemo() ? 'Leave demo' : 'Sign out'}</button>
    </div>
  )
}

const VIEWS = [
  ['home', 'Home', 'Your day, your completion and every area at a glance.'],
  ['todo', 'To-do', 'Daily, weekly and one-time goals, plus wake-up and bedtime.'],
  ['overview', 'Dashboard', 'Every area of life in one view.'],
  ['trackers', 'Trackers', 'Books, writing, movies and anime, games, interviews and more.'],
  ['gym', 'Gym', 'Your split, what is next, and today\'s session log.'],
  ['stats', 'Stats', 'Knowledge, Guts, Proficiency, Kindness and Charm.'],
  ['journal', 'Journal', 'The daily journal and what it added.'],
  ['story', 'Main story', 'The job switch, objective by objective.'],
  ['calendar', 'Calendar', 'This week, day by day.'],
  ['confidants', 'Confidants', 'Every channel of your life and its rank.'],
  ['log', 'Log', 'Write down what you did.'],
  ['history', 'History', 'Every change, newest first.'],
] as const
type View = typeof VIEWS[number][0]
const readView = (): View => { const h = location.hash.slice(1); return (VIEWS.find(v => v[0] === h)?.[0] ?? 'home') as View }
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** One section at a time, picked from the nav or the home deck; the address (#todo, #gym…) keeps your place. */
function useView() {
  const [v, setV] = useState<View>(readView)
  useEffect(() => {
    const f = () => { setV(readView()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return v
}
const goView = (v: View) => { if (location.hash.slice(1) !== v) location.hash = v }

/** Cards lean toward the mouse, in 3D. Off for touch and for reduced motion. */
function useTilt() {
  useEffect(() => {
    if (reduced()) return
    const sel = '.tilt,.tile,.gd'
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const el = (e.target as Element).closest?.(sel) as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 10}deg`)
      el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`)
    }
    const out = (e: PointerEvent) => {
      const el = (e.target as Element).closest?.(sel) as HTMLElement | null
      if (el && !el.contains(e.relatedTarget as Node | null)) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry') }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerout', out)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerout', out) }
  }, [])
}

function Dashboard() {
  useAutoResume()
  useTilt()
  const view = useView()
  const [now, setNow] = useState(new Date())
  const [kind, setKind] = useState<RecKind>('book')
  const goKind = (k: RecKind) => { if (k !== 'workout') setKind(k); goView(k === 'workout' ? 'gym' : 'trackers') }
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])
  const life = useLife()

  return (
    <>
      <SyncBar />
      <LinkImport />
      <nav className="scroll" aria-label="Sections">
        {VIEWS.map(([h, t]) => <a key={h} href={`#${h}`} aria-current={view === h ? 'page' : undefined}>{t}</a>)}
        <button className="b g sm" disabled={!canUndo()} onClick={undo}>Undo</button>
      </nav>
      <main className="view" key={view}>
        {view === 'home' && <Home now={now} />}
        {view === 'todo' && <Todo />}
        {view === 'overview' && <Overview go={goKind} />}
        {view === 'trackers' && <Records kind={kind} setKind={setKind} />}
        {view === 'gym' && <Gym />}
        {view === 'stats' && <Stats />}
        {view === 'journal' && <Journal />}
        {view === 'story' && <Story />}
        {view === 'calendar' && <Calendar now={now} />}
        {view === 'confidants' && <Confidants />}
        {view === 'log' && <LogForm />}
        {view === 'history' && <History log={life.log} />}
      </main>
      <footer className="band"><div className="wrap">Life Quest saves to the Life Quest folder in your Google Drive: life.json (stats, trackers, story and calendar), activity-log.csv and a daily copy in Backups.</div></footer>
    </>
  )
}

/** The front page: date, a turning 3D cube of your stats, completion, and a deck of every section. */
function Home({ now }: { now: Date }) {
  const life = useLife()
  const pct = completion(life)
  const next = life.story.find(o => o.when && !o.done && new Date(o.when) > now) ?? life.story.find(o => !o.done)
  let when = next?.detail ?? ''
  if (next?.when) { const h = Math.round((new Date(next.when).getTime() - now.getTime()) / 36e5); if (h > 0) when += h < 48 ? ` · in ${h} hours` : ` · in ${Math.round(h / 24)} days` }
  const t = ymd(now)
  const rts = life.routines ?? []
  const onceLeft = rts.filter(r => r.per === 'once' && !r.done.length).length
  const dailyLeft = rts.filter(r => r.per === 'day' && !r.done.includes(t) && !r.skipped?.includes(t)).length
  const facts: Partial<Record<View, string>> = {
    todo: rts.length ? `${dailyLeft} daily left today · ${onceLeft} one-time` : 'Import your starter file',
    trackers: `${(life.records ?? []).length} records`,
    gym: life.gym ? `${life.gym.days.length}-day split` : 'No plan yet',
    stats: STATS.map(s => `${s.name.slice(0, 3)} ${life.stats[s.id].rank}`).join(' · '),
    story: `${life.story.filter(o => o.done).length} of ${life.story.length} cleared`,
    confidants: `${CONFIDANTS.length} channels`,
    history: `${life.log.length} changes`,
  }
  const faces = [['Done', `${pct}%`], ...STATS.map(s => [s.name, `R${life.stats[s.id].rank}`])]
  return (
    <>
      <header className="hero band">
        <div className="wrap hg">
          <div className="date">
            <h1 className="md">{now.getMonth() + 1}<span>/</span>{now.getDate()}</h1>
            <div className="dw">{DN[now.getDay()]}</div>
            <p>Every area of life, ranked and ticked off.</p>
          </div>
          <div className="hr">
            <div className="cube-wrap" aria-hidden="true">
              <div className="cube">{faces.map(([a, b], i) => <div key={a} className={`f f${i}`}><small>{a}</small><b>{b}</b></div>)}</div>
            </div>
            <div className="card">
              <div className="lab">Overall completion</div>
              <div className="pct">{pct}%</div>
              <div className="meter"><i style={{ width: `${pct}%` }} /></div>
              <div className="next">Next on the main story<b>{next ? next.title : 'All objectives cleared'}</b>{when}</div>
            </div>
          </div>
        </div>
      </header>
      <section className="band deckband">
        <div className="wrap">
          <div className="deck">
            {VIEWS.filter(v => v[0] !== 'home').map(([id, name, blurb], i) => (
              <a key={id} href={`#${id}`} className="dk tilt" style={{ '--i': i } as React.CSSProperties}>
                <span className="no">{String(i + 1).padStart(2, '0')}</span>
                <b>{name}</b>
                <span className="small">{blurb}</span>
                {facts[id] && <span className="fact">{facts[id]}</span>}
              </a>))}
          </div>
        </div>
      </section>
    </>
  )
}

function Stats() {
  const life = useLife()
  return (
    <section className="band" id="stats">
      <div className="wrap">
        <h2>Social stats</h2>
        <div className="stats">
          {STATS.map(s => { const v = life.stats[s.id]; return (
            <div className="st tilt" key={s.id}>
              <h3>{s.name}</h3>
              <div className="rk">Rank {v.rank}: {s.ranks[v.rank - 1]}</div>
              <div className="pips">{[1, 2, 3, 4, 5].map(i => <i key={i} className={i <= v.rank ? 'on' : ''} />)}</div>
              <div className="ptbar"><i style={{ width: `${v.rank >= 5 ? 100 : v.pts * 10}%` }} /></div>
              <div className="small">{v.rank >= 5 ? 'Max rank' : `${v.pts} of 10 points to the next rank`}</div>
              <div className="src">{s.src}</div>
              <div className="row"><button className="b" onClick={() => statPoint(s.id, 1)}>+1 point</button><button className="b g" aria-label={`Remove a point from ${s.name}`} onClick={() => statPoint(s.id, -1)}>−1</button></div>
            </div>) })}
        </div>
        <p className="small">Starting ranks are a first guess. 10 points ranks a stat up.</p>
      </div>
    </section>
  )
}

function Confidants() {
  const life = useLife()
  return (
    <section className="band" id="confidants">
      <div className="wrap">
        <h2>Confidants</h2>
        <div className="cg">
          {CONFIDANTS.map(c => { const r = life.conf[c.id] ?? 1; return (
            <div className="cf" key={c.id}>
              <div className={`n ${r >= 10 ? 'max' : ''}`}>{r >= 10 ? 'MAX' : r}</div>
              <div><b>{c.name}</b><span className="ar">{c.arcana} · rank {r} of 10</span><div className="bar"><i style={{ width: `${r * 10}%` }} /></div></div>
              <div className="ctl"><button aria-label={`Lower ${c.name}`} onClick={() => confRank(c.id, -1)}>−</button><button className="up" aria-label={`Raise ${c.name}`} onClick={() => confRank(c.id, 1)}>+</button></div>
            </div>) })}
        </div>
      </div>
    </section>
  )
}

function Story() {
  const life = useLife()
  const [t, setT] = useState('')
  const [d, setD] = useState('')
  const add = (e: FormEvent) => { e.preventDefault(); if (t.trim()) { addObjective(t.trim(), d.trim()); setT(''); setD('') } }
  return (
    <section className="band story" id="story">
      <div className="wrap">
        <h2>Main story: the job switch</h2>
        <ul className="obj">
          {life.story.map(o => (
            <li key={o.id}>
              <label className={`${o.done ? 'done' : ''} ${o.boss ? 'boss' : ''}`}>
                <input type="checkbox" id={`o-${o.id}`} checked={o.done} onChange={e => toggleObjective(o.id, e.target.checked)} />
                <span><span className="t">{o.title}</span><span className="d">{o.detail}{o.doneAt ? ` · cleared ${o.doneAt}` : ''}</span></span>
              </label>
              {!o.boss && <button className="x" aria-label={`Remove ${o.title}`} onClick={() => removeObjective(o.id)}>×</button>}
            </li>))}
        </ul>
        <form className="inline" onSubmit={add}>
          <input id="obj-title" value={t} onChange={e => setT(e.target.value)} placeholder="New objective, like round 2" aria-label="New objective" />
          <input id="obj-detail" value={d} onChange={e => setD(e.target.value)} placeholder="Details or date" aria-label="Details" />
          <button className="b blk" type="submit">Add</button>
        </form>
      </div>
    </section>
  )
}

function Calendar({ now }: { now: Date }) {
  const life = useLife()
  const today = ymd(now)
  const start = new Date(now); start.setDate(now.getDate() - 1)
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return ymd(x) })
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('')
  const [title, setTitle] = useState('')
  const [key, setKey] = useState(false)
  const add = (e: FormEvent) => { e.preventDefault(); if (title.trim() && date) { addAgenda({ date, time: time.trim() || 'Any time', title: title.trim(), key }); setTitle(''); setTime(''); setKey(false) } }
  const gym = gymAhead(life, days)
  // When gym is a daily to-do, the calendar shows the split in order from today, so a skipped day pushes the rest along.
  const shown = (d: string) => life.agenda.filter(a => a.date === d && !(gym.size && d >= today && /^Gym:/.test(a.title)))
  const later = life.agenda.filter(a => a.date > days[6] && !(gym.size && /^Gym:/.test(a.title))).sort((a, b) => a.date.localeCompare(b.date))
  return (
    <section className="band" id="calendar">
      <div className="wrap">
        <h2>This week</h2>
        <div className="week">
          {days.map(d => { const dt = parseDay(d); const evs = shown(d); const g = gym.get(d); return (
            <div key={d} className={`day ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`}>
              <div className="hd"><b>{dt.getMonth() + 1}/{dt.getDate()}</b><span>{DN[dt.getDay()]}</span></div>
              {g && <div className="ev"><time>{life.gym?.time ?? 'Gym'}</time><span>Gym: {g.title}{g.note ? ` (${g.note})` : ''}</span></div>}
              {evs.map(a => <div key={a.id} className={`ev ${a.key ? 'k' : ''}`}><time>{a.time}</time><span>{a.title}</span><button className="x sm" aria-label={`Remove ${a.title}`} onClick={() => removeAgenda(a.id)}>×</button></div>)}
            </div>) })}
        </div>
        {later.length > 0 && <p className="small">Later: {later.map(a => `${a.date} ${a.title}`).join(' · ')}</p>}
        <form className="inline" onSubmit={add}>
          <input id="ag-date" type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Date" />
          <input id="ag-time" value={time} onChange={e => setTime(e.target.value)} placeholder="Time, like 3 PM" aria-label="Time" />
          <input id="ag-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="What's on" aria-label="Event" />
          <label className="chk"><input id="ag-key" type="checkbox" checked={key} onChange={e => setKey(e.target.checked)} /> Key event</label>
          <button className="b" type="submit">Add</button>
        </form>
      </div>
    </section>
  )
}

function LogForm() {
  const [text, setText] = useState('')
  const [stat, setStat] = useState<StatId>('knowledge')
  const [conf, setConf] = useState('')
  const [mins, setMins] = useState('')
  const [note, setNote] = useState('')
  const [done, setDone] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    logActivity({ text: text.trim(), stat, confidant: conf, minutes: Number(mins) || undefined, note: note.trim() })
    setDone(`Logged. ${STATS.find(s => s.id === stat)?.name} +1 point.`)
    setText(''); setMins(''); setNote('')
  }
  return (
    <section className="band" id="log">
      <div className="wrap">
        <h2>Today's log</h2>
        <form className="lf" onSubmit={submit}>
          <label htmlFor="lt">What did you do?</label>
          <input id="lt" value={text} onChange={e => setText(e.target.value)} placeholder="Read 30 pages" />
          <div className="two">
            <div><label htmlFor="ls">Stat it built</label><select id="ls" value={stat} onChange={e => setStat(e.target.value as StatId)}>{STATS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label htmlFor="lc">Confidant</label><select id="lc" value={conf} onChange={e => setConf(e.target.value)}><option value="">None</option>{CONFIDANTS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label htmlFor="lm">Minutes</label><input id="lm" type="number" inputMode="numeric" min="0" value={mins} onChange={e => setMins(e.target.value)} /></div>
          </div>
          <label htmlFor="ln">Note</label>
          <textarea id="ln" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="How it went, what's next" />
          <div className="row"><button className="b" type="submit">Log it, +1 point</button><span className="small" role="status">{done}</span></div>
        </form>
      </div>
    </section>
  )
}

function History({ log }: { log: Entry[] }) {
  const [kind, setKind] = useState('all')
  const [q, setQ] = useState('')
  const [n, setN] = useState(40)
  const rows = log.filter(e => (kind === 'all' || e.kind === kind) && (!q || (e.text + ' ' + (e.note ?? '')).toLowerCase().includes(q.toLowerCase()))).slice().reverse()
  const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
  return (
    <section className="band" id="history">
      <div className="wrap">
        <h2>History</h2>
        <div className="inline">
          <select id="hk" aria-label="Kind" value={kind} onChange={e => setKind(e.target.value)}>
            {[['all', 'Everything'], ['log', 'Daily logs'], ['record', 'Trackers'], ['journal', 'Journal'], ['stat', 'Stat points'], ['confidant', 'Confidant ranks'], ['story', 'Main story'], ['agenda', 'Calendar']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
          <input id="hq" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search history" />
        </div>
        <ul className="entries">
          {rows.length === 0 && <li><span className="small">Nothing recorded yet. Every change you make lands here and in your Drive.</span></li>}
          {rows.slice(0, n).map(e => (
            <li key={e.id}>
              <span>{e.text}{e.minutes ? ` · ${e.minutes} min` : ''}{e.note && <span className="note">{e.note}</span>}
                <span className="tag">{[e.stat && STATS.find(s => s.id === e.stat)?.name, e.confidant && CONFIDANTS.find(c => c.id === e.confidant)?.name].filter(Boolean).join(' · ')}</span></span>
              <span className="small">{fmt(e.at)}</span>
            </li>))}
        </ul>
        {rows.length > n && <button className="b g" onClick={() => setN(n + 40)}>Show more</button>}
      </div>
    </section>
  )
}

function Journal() {
  const life = useLife()
  const j = useJournal()
  const sync = useSyncState()
  const [err, setErr] = useState('')
  const [key, setKey] = useState('')
  const linked = Boolean(life.journal?.fileId)
  const go = () => { setErr(''); linkJournal().catch(e => setErr((e as Error).message)) }
  return (
    <section className="band jr" id="journal">
      <div className="wrap">
        <h2>Daily journal</h2>
        {!linked ? (
          <div className="jl">
            <p>Each night Claude writes a "Life Quest journal" file to your Google Drive from your Claude Duet chats. Link it once and the app applies each new day's points here.</p>
            {!getApiKey() ? (
              <div className="inline">
                <input id="apikey" value={key} onChange={e => setKey(e.target.value)} placeholder="Google API key (Cloud Console → Credentials)" aria-label="Google API key" />
                <button className="b" disabled={!key.trim()} onClick={() => setApiKey(key)}>Save key</button>
              </div>
            ) : <button className="b" disabled={!sync.syncing} onClick={go}>{sync.syncing ? 'Link the journal file' : 'Reconnect Drive to link'}</button>}
            {err && <p className="err">{err}</p>}
          </div>
        ) : (
          <>
            <div className="row">
              <span className="small">Reading {life.journal!.name}{j.lastAt ? ' · checked just now' : ''}</span>
              <button className="b g sm" disabled={j.loading || !sync.syncing} onClick={() => refreshJournal()}>{j.loading ? 'Checking…' : 'Check now'}</button>
              <button className="b g sm" disabled={!sync.syncing} onClick={go}>Link another file</button>
            </div>
            {j.error && <p className="err">{j.error}</p>}
            <div className="days">
              {j.days.length === 0 && <p className="small">{sync.syncing ? 'No days in the journal yet.' : 'Reconnect Drive to read the journal.'}</p>}
              {j.days.slice(0, 14).map(d => (
                <article key={d.date} className="jd">
                  <h3>{d.date}</h3>
                  {d.summary && <p>{d.summary}</p>}
                  {d.items && d.items.length > 0 && <ul>{d.items.slice(0, 20).map((it, i) => <li key={i}>{it.area && <b>{it.area}: </b>}{it.text}</li>)}</ul>}
                  {d.points && d.points.length > 0 && <p className="small">{d.points.map(p => `${STATS.find(s => s.id === p.stat)?.name ?? p.stat} +${p.n ?? 1}`).join(' · ')}</p>}
                </article>))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
