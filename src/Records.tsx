// The trackers: books (with chapter notes and reviews), watched, games, interviews, events, projects and certifications.
import { useMemo, useState, type FormEvent } from 'react'
import { KINDS, kindInfo, type Rec, type RecKind } from './data'
import { fromBookmory, fromInterviews, fromStarter, looksLikeBookmory, looksLikeInterviews } from './importers'
import { addChapter, importRecords, removeChapter, removeRecord, saveRecord, today, useLife } from './store'

const stars = (n?: number) => n === undefined ? '' : '★'.repeat(Math.floor(n)) + (n % 1 >= 0.5 ? '½' : '')
const numOrUndef = (s: string) => { const n = Number(s); return s.trim() === '' || !isFinite(n) ? undefined : n }

export function Records({ kind, setKind }: { kind: RecKind; setKind: (k: RecKind) => void }) {
  const life = useLife()
  const info = kindInfo(kind)
  const [status, setStatus] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [n, setN] = useState(30)
  const all = useMemo(() => (life.records ?? []).filter(r => r.kind === kind), [life.records, kind])
  const order = (r: Rec) => info.active.includes(r.status) ? 0 : info.done.includes(r.status) ? 1 : 2
  const rows = all
    .filter(r => (status === 'all' || r.status === status) && (!q || `${r.title} ${r.sub ?? ''} ${r.tags ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => order(a) - order(b) || (b.date ?? b.start ?? '').localeCompare(a.date ?? a.start ?? '') || a.title.localeCompare(b.title))
  const count = (st: string) => all.filter(r => r.status === st).length
  return (
    <section className="band rec" id="trackers">
      <div className="wrap">
        <h2>Trackers</h2>
        <div className="tabs" role="tablist">
          {KINDS.map(k => (
            <button key={k.id} role="tab" aria-selected={k.id === kind} className={k.id === kind ? 'on' : ''} onClick={() => { setKind(k.id); setStatus('all'); setOpen(null); setN(30) }}>
              {k.name} <span>{(life.records ?? []).filter(r => r.kind === k.id).length}</span>
            </button>))}
        </div>
        <div className="chips">
          <button className={status === 'all' ? 'on' : ''} onClick={() => setStatus('all')}>All {all.length}</button>
          {info.statuses.map(st => <button key={st} className={status === st ? 'on' : ''} onClick={() => setStatus(st)}>{st} {count(st)}</button>)}
        </div>
        <div className="inline">
          <input id="rq" value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${info.name.toLowerCase()}`} aria-label={`Search ${info.name}`} />
          <button className="b" onClick={() => setOpen(open === 'new' ? null : 'new')}>Add {info.one}</button>
        </div>
        {open === 'new' && <Editor kind={kind} onDone={() => setOpen(null)} />}
        <ul className="recs">
          {rows.length === 0 && <li className="small">Nothing here yet. Add one, or import a file below.</li>}
          {rows.slice(0, n).map(r => (
            <li key={r.id} className={open === r.id ? 'open' : ''}>
              <button className="rh" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                <span className="tt"><b>{r.title}</b>{r.sub && <span className="small"> · {r.sub}</span>}</span>
                <span className={`st ${info.done.includes(r.status) ? 'd' : info.active.includes(r.status) ? 'a' : ''}`}>{r.status}</span>
                <span className="small">{[r.date ?? r.start, stars(r.rating), r.total && r.progress !== undefined && !info.done.includes(r.status) ? `${r.progress}/${r.total} ${info.unit ?? ''}` : '', r.chapters?.length ? `${r.chapters.length} notes` : ''].filter(Boolean).join(' · ')}</span>
                {r.total && r.progress !== undefined ? <span className="pb"><i style={{ width: `${Math.min(100, (r.progress / r.total) * 100)}%` }} /></span> : null}
              </button>
              {open === r.id && <Editor kind={kind} rec={r} onDone={() => setOpen(null)} />}
            </li>))}
        </ul>
        {rows.length > n && <button className="b g" onClick={() => setN(n + 30)}>Show more</button>}
        <Importer />
      </div>
    </section>
  )
}

function Editor({ kind, rec, onDone }: { kind: RecKind; rec?: Rec; onDone: () => void }) {
  const info = kindInfo(kind)
  const [f, setF] = useState({
    title: rec?.title ?? '', sub: rec?.sub ?? '', status: rec?.status ?? info.statuses[kind === 'interview' ? 1 : 0], date: rec?.date ?? '', start: rec?.start ?? '',
    rating: rec?.rating?.toString() ?? '', progress: rec?.progress?.toString() ?? '', total: rec?.total?.toString() ?? '', review: rec?.review ?? '', notes: rec?.notes ?? '', tags: rec?.tags ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const id = rec?.id ?? 'new'
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!f.title.trim()) return
    const done = info.done.includes(f.status)
    saveRecord({
      id: rec?.id, kind, title: f.title.trim(), sub: f.sub.trim() || undefined, status: f.status,
      date: f.date || (done && !rec?.date ? today() : undefined), start: f.start || undefined,
      rating: numOrUndef(f.rating), progress: numOrUndef(f.progress), total: numOrUndef(f.total),
      review: f.review.trim() || undefined, notes: f.notes.trim() || undefined, tags: f.tags.trim() || undefined,
    })
    onDone()
  }
  return (
    <div className="ed">
      <form onSubmit={save} className="lf">
        <div className="two">
          <div><label htmlFor={`t-${id}`}>{kind === 'interview' ? 'Company' : 'Title'}</label><input id={`t-${id}`} value={f.title} onChange={set('title')} required /></div>
          <div><label htmlFor={`s-${id}`}>{info.sub}</label><input id={`s-${id}`} value={f.sub} onChange={set('sub')} /></div>
          <div><label htmlFor={`st-${id}`}>Status</label><select id={`st-${id}`} value={f.status} onChange={set('status')}>{info.statuses.map(s => <option key={s}>{s}</option>)}</select></div>
          <div><label htmlFor={`sd-${id}`}>Started</label><input id={`sd-${id}`} type="date" value={f.start} onChange={set('start')} /></div>
          <div><label htmlFor={`d-${id}`}>{kind === 'interview' || kind === 'event' ? 'Date' : kind === 'cert' ? 'Earned on' : 'Finished on'}</label><input id={`d-${id}`} type="date" value={f.date} onChange={set('date')} /></div>
          <div><label htmlFor={`r-${id}`}>Rating out of 5</label><input id={`r-${id}`} type="number" inputMode="decimal" min="0" max="5" step="0.5" value={f.rating} onChange={set('rating')} /></div>
          {info.unit && <>
            <div><label htmlFor={`p-${id}`}>Progress ({info.unit})</label><input id={`p-${id}`} type="number" inputMode="numeric" min="0" value={f.progress} onChange={set('progress')} /></div>
            <div><label htmlFor={`to-${id}`}>Total ({info.unit})</label><input id={`to-${id}`} type="number" inputMode="numeric" min="0" value={f.total} onChange={set('total')} /></div>
          </>}
          <div><label htmlFor={`tg-${id}`}>Tags</label><input id={`tg-${id}`} value={f.tags} onChange={set('tags')} placeholder="Comma separated" /></div>
        </div>
        <label htmlFor={`rv-${id}`}>{kind === 'interview' ? 'How it went' : kind === 'project' ? 'Summary' : 'Review'}</label>
        <textarea id={`rv-${id}`} rows={4} value={f.review} onChange={set('review')} />
        <label htmlFor={`n-${id}`}>Notes</label>
        <textarea id={`n-${id}`} rows={2} value={f.notes} onChange={set('notes')} />
        <div className="row">
          <button className="b" type="submit">Save</button>
          <button className="b g" type="button" onClick={onDone}>Close</button>
          {rec && <button className="b g" type="button" onClick={() => { if (confirm(`Remove ${rec.title}?`)) { removeRecord(rec.id); onDone() } }}>Remove</button>}
          {!rec && info.done.includes(f.status) && <span className="small">Saving as {f.status} earns +1 point.</span>}
        </div>
      </form>
      {rec && <Chapters rec={rec} />}
    </div>
  )
}

function Chapters({ rec }: { rec: Rec }) {
  const info = kindInfo(rec.kind)
  const [t, setT] = useState('')
  const [note, setNote] = useState('')
  const [p, setP] = useState('')
  const label = rec.kind === 'book' ? 'Chapter' : rec.kind === 'watch' ? 'Episode' : rec.kind === 'game' ? 'Session' : rec.kind === 'cert' ? 'Module' : 'Update'
  const add = (e: FormEvent) => { e.preventDefault(); if (!t.trim()) return; addChapter(rec.id, t.trim(), note.trim(), numOrUndef(p)); setT(''); setNote(''); setP('') }
  return (
    <div className="chs">
      <h3>{label} notes</h3>
      <ol>
        {(rec.chapters ?? []).map(c => (
          <li key={c.id}><b>{c.title}</b> <span className="small">{c.at}</span>{c.note && <span className="note">{c.note}</span>}
            <button className="x sm" aria-label={`Remove ${c.title}`} onClick={() => removeChapter(rec.id, c.id)}>×</button></li>))}
      </ol>
      <form className="lf" onSubmit={add}>
        <div className="two">
          <div><label htmlFor={`ct-${rec.id}`}>{label}</label><input id={`ct-${rec.id}`} value={t} onChange={e => setT(e.target.value)} placeholder={rec.kind === 'book' ? 'Chapter 12: ...' : ''} /></div>
          {info.unit && <div><label htmlFor={`cp-${rec.id}`}>Now at ({info.unit})</label><input id={`cp-${rec.id}`} type="number" inputMode="numeric" min="0" value={p} onChange={e => setP(e.target.value)} /></div>}
        </div>
        <label htmlFor={`cn-${rec.id}`}>What stayed with you</label>
        <textarea id={`cn-${rec.id}`} rows={2} value={note} onChange={e => setNote(e.target.value)} />
        <div className="row"><button className="b" type="submit">Add {label.toLowerCase()} note</button></div>
      </form>
    </div>
  )
}

function Importer() {
  const [msg, setMsg] = useState('')
  async function pick(file: File | undefined) {
    if (!file) return
    setMsg('Reading…')
    try {
      const text = await file.text()
      if (/\.json$/i.test(file.name) || text.trim().startsWith('{')) {
        const s = fromStarter(text)
        const r = importRecords(s.records ?? [], file.name, { story: s.story, agenda: s.agenda })
        setMsg(`Added ${r.added} and updated ${r.updated} records${s.story?.length ? `, plus ${s.story.length} main story objectives` : ''}${s.agenda?.length ? ` and ${s.agenda.length} calendar items` : ''}.`)
      } else if (looksLikeBookmory(text)) {
        const recs = fromBookmory(text)
        const r = importRecords(recs, 'Bookmory export')
        setMsg(`Bookmory: ${recs.filter(x => x.status === 'finished').length} finished, ${recs.filter(x => x.status === 'reading').length} reading, ${recs.filter(x => x.status === 'to read').length} to read. ${r.added} added, ${r.updated} updated.`)
      } else if (looksLikeInterviews(text)) {
        const recs = fromInterviews(text)
        const r = importRecords(recs, 'interview sheet')
        setMsg(`Interviews: ${r.added} added, ${r.updated} updated.`)
      } else setMsg('This file is not a Bookmory export, an interview sheet CSV or a Life Quest starter file.')
    } catch (e) { setMsg(`Couldn't read that file: ${(e as Error).message}`) }
  }
  return (
    <div className="imp">
      <h3>Import</h3>
      <p className="small">Books come from Bookmory: export a fresh CSV there (it saves to your Drive), then pick it here. Each import updates status, dates and ratings, adds new books, and keeps your reviews and chapter notes. This also takes your interview sheet saved as CSV, or a Life Quest starter file.</p>
      <label className="b g filebtn">Choose a file<input type="file" accept=".csv,.json,text/csv,application/json" onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} /></label>
      <p className="small" role="status">{msg}</p>
    </div>
  )
}
