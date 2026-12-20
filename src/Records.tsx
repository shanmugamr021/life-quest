// The trackers: books (with chapter notes and reviews), watched, games, interviews, events, projects and certifications.
import { useMemo, useState, type FormEvent } from 'react'
import { KINDS, kindInfo, MOVED_KINDS, words, type Chapter, type Rec, type RecKind } from './data'
import { Desk, Fixes, Play } from './Writing'
import { fromBookmory, fromInterviews, fromLibrary, fromList, looksLikeLibrary, fromNetflix, fromStarter, looksLikeBookmory, looksLikeInterviews, looksLikeList, looksLikeNetflix } from './importers'
import { SectionHead } from './ui'
import { addChapter, importRecords, patchChapter, putChapters, removeChapter, removeRecord, saveRecord, today, useLife } from './store'

const stars = (n?: number) => n === undefined ? '' : '★'.repeat(Math.floor(n)) + (n % 1 >= 0.5 ? '½' : '')
export const storyWords = (r: Rec) => (r.chapters ?? []).reduce((a, c) => a + words(c.text), 0) || r.wc || 0
const numOrUndef = (s: string) => { const n = Number(s); return s.trim() === '' || !isFinite(n) ? undefined : n }

export function Records({ kind, setKind, embed }: { kind: RecKind; setKind: (k: RecKind) => void; embed?: boolean }) {
  const life = useLife()
  const info = kindInfo(kind)
  const [status, setStatus] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [n, setN] = useState(30)
  const all = useMemo(() => (life.records ?? []).filter(r => r.kind === kind && !(kind === 'writing' && r.short)), [life.records, kind])
  const order = (r: Rec) => info.active.includes(r.status) ? 0 : info.done.includes(r.status) ? 1 : 2
  const rows = all
    .filter(r => (status === 'all' || r.status === status) && (!q || `${r.title} ${r.sub ?? ''} ${r.tags ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => order(a) - order(b) || (b.date ?? b.start ?? '').localeCompare(a.date ?? a.start ?? '') || a.title.localeCompare(b.title))
  const count = (st: string) => all.filter(r => r.status === st).length
  const body = <>
        {kind === 'writing' && <Desk recs={all} onOpen={id => { setStatus('all'); setQ(''); setOpen(id); setN(Math.max(n, all.length)); setTimeout(() => document.getElementById(`rec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }} />}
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
            <li key={r.id} id={`rec-${r.id}`} className={open === r.id ? 'open' : ''}>
              <button className="rh" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                <span className="tt"><b>{r.title}</b>{r.sub && <span className="small"> · {r.sub}</span>}</span>
                <span className={`st ${info.done.includes(r.status) ? 'd' : info.active.includes(r.status) ? 'a' : ''}`}>{r.status}</span>
                <span className="small">{[r.date ?? r.start, stars(r.rating), r.total && r.progress !== undefined && !info.done.includes(r.status) ? `${r.progress}/${r.total} ${info.unit ?? ''}` : '', r.kind === 'writing' ? `${r.short ? 'short story · ' : ''}${r.chapters?.length ? `${r.chapters.length} chapters · ` : ''}${storyWords(r).toLocaleString()} words` : r.chapters?.length ? `${r.chapters.length} notes` : ''].filter(Boolean).join(' · ')}</span>
                {r.total && r.progress !== undefined ? <span className="pb"><i style={{ width: `${Math.min(100, (r.progress / r.total) * 100)}%` }} /></span> : null}
              </button>
              {open === r.id && <Editor kind={kind} rec={r} onDone={() => setOpen(null)} />}
            </li>))}
        </ul>
        {rows.length > n && <button className="b g" onClick={() => setN(n + 30)}>Show more</button>}
        <Importer kind={kind} />
  </>
  if (embed) return <div className="rec">{body}</div>
  return (
    <section className="band rec" id="trackers">
      <div className="wrap">
        <SectionHead title="Trackers" sub={`${info.name}: everything you have, are on now, or want to get to.`}
          figs={[{ label: 'in the list', n: all.length }, { label: 'done', n: all.filter(r => info.done.includes(r.status)).length }, { label: 'on now', n: all.filter(r => info.active.includes(r.status)).length }]} />
        <div className="tabs" role="tablist">
          {KINDS.filter(k => !MOVED_KINDS.includes(k.id)).map(k => (
            <button key={k.id} role="tab" aria-selected={k.id === kind} className={k.id === kind ? 'on' : ''} onClick={() => { if (k.id === 'writing') { location.hash = 'writing'; return } setKind(k.id); setStatus('all'); setQ(''); setOpen(null); setN(30) }}>
              {k.name} <span>{(life.records ?? []).filter(r => r.kind === k.id).length}</span>
            </button>))}
        </div>
        {body}
      </div>
    </section>
  )
}

export function Editor({ kind, rec, onDone, short }: { kind: RecKind; rec?: Rec; onDone: () => void; short?: boolean }) {
  const info = kindInfo(kind)
  const [f, setF] = useState({
    title: rec?.title ?? '', sub: rec?.sub ?? '', status: rec?.status ?? info.statuses[kind === 'interview' ? 1 : 0], date: rec?.date ?? '', start: rec?.start ?? '',
    rating: rec?.rating?.toString() ?? '', progress: rec?.progress?.toString() ?? '', total: rec?.total?.toString() ?? '', review: rec?.review ?? '', notes: rec?.notes ?? '', tags: rec?.tags ?? '',
    target: rec?.target?.toString() ?? '', due: rec?.due ?? '', short: rec?.short ?? short ? 'yes' : '', cname: rec?.contest?.name ?? '', cdead: rec?.contest?.deadline ?? '', csent: rec?.contest?.sent ?? '', cto: rec?.contest?.to ?? '', cres: rec?.contest?.result ?? '',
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
      ...(kind === 'writing' ? {
        target: numOrUndef(f.target), due: f.due || undefined, short: f.short === 'yes' || undefined,
        contest: f.cname.trim() ? { name: f.cname.trim(), deadline: f.cdead || undefined, sent: f.csent || undefined, to: f.cto.trim() || undefined, result: f.cres.trim() || undefined } : undefined,
      } : {}),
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
          {kind === 'writing' && <>
            <div><label htmlFor={`wt-${id}`}>Word target</label><input id={`wt-${id}`} type="number" inputMode="numeric" min="0" step="500" value={f.target} onChange={set('target')} /></div>
            <div><label htmlFor={`wd-${id}`}>Finish by</label><input id={`wd-${id}`} type="date" value={f.due} onChange={set('due')} /></div>
            <div><label htmlFor={`ws-${id}`}>Shelf</label><select id={`ws-${id}`} value={f.short} onChange={set('short')}><option value="">Long story</option><option value="yes">Short story</option></select></div>
            <div><label htmlFor={`cn-${id}`}>Contest</label><input id={`cn-${id}`} value={f.cname} onChange={set('cname')} /></div>
            <div><label htmlFor={`cd-${id}`}>Contest deadline</label><input id={`cd-${id}`} type="date" value={f.cdead} onChange={set('cdead')} /></div>
            <div><label htmlFor={`cs-${id}`}>Sent on</label><input id={`cs-${id}`} type="date" value={f.csent} onChange={set('csent')} /></div>
            <div><label htmlFor={`ct2-${id}`}>Sent to</label><input id={`ct2-${id}`} value={f.cto} onChange={set('cto')} /></div>
            <div><label htmlFor={`cr-${id}`}>Result</label><input id={`cr-${id}`} value={f.cres} onChange={set('cres')} placeholder="Awaiting result" /></div>
          </>}
        </div>
        <label htmlFor={`rv-${id}`}>{kind === 'interview' ? 'How it went' : kind === 'project' || kind === 'writing' ? 'Summary' : 'Review'}</label>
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
      {rec && (rec.kind === 'writing' ? <Manuscript rec={rec} /> : <Chapters rec={rec} />)}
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

/** Import one file's text (any format the Import box takes). Returns what happened, in a sentence. */
export function importText(text: string, name: string): string {
  const lib = text.trim().startsWith('{') ? (() => { try { const j = JSON.parse(text); return looksLikeLibrary(j) ? j : null } catch { return null } })() : null
  if (lib) {
    const recs = fromLibrary(lib)
    const r = importRecords(recs, 'story library')
    return `My writing: ${recs.length} stories, ${recs.reduce((a, x) => a + (x.chapters?.length ?? 0), 0)} chapters with their full text. ${r.added} added, ${r.updated} updated.`
  } else if (/\.json$/i.test(name) || text.trim().startsWith('{')) {
    const s = fromStarter(text)
    const r = importRecords(s.records ?? [], name, { story: s.story, agenda: s.agenda, gym: s.gym, routines: s.routines, patches: s.patches, cast: s.cast, storyFocus: s.storyFocus })
    const parts = [
      r.added || r.updated ? `${r.added} records added and ${r.updated} updated` : '',
      s.routines?.length || s.patches?.length ? `${r.todo.added} to-dos added and ${r.todo.updated + r.todo.patched} updated${r.todo.merged ? ` (${r.todo.merged} old ones merged into them, ticks kept)` : ''}` : '',
      s.story?.length ? `${s.story.length} main story objectives` : '',
      s.agenda?.length ? `${s.agenda.length} calendar items` : '',
      s.gym ? `your ${s.gym.days.length}-day gym plan` : '',
      s.records?.some(r => r.queue?.length) ? `story to-do: ${s.records.reduce((a, r) => a + (r.queue?.length ?? 0), 0)} steps` : '',
      s.cast?.length ? `story cast: ${r.cast.added} characters added and ${r.cast.updated} updated` : '',
    ].filter(Boolean)
    return parts.length ? `Done: ${parts.join(', ')}.` : 'Nothing new in this file: everything in it was already here.'
  } else if (looksLikeBookmory(text)) {
    const recs = fromBookmory(text)
    const r = importRecords(recs, 'Bookmory export')
    return `Bookmory: ${recs.filter(x => x.status === 'finished').length} finished, ${recs.filter(x => x.status === 'reading').length} reading, ${recs.filter(x => x.status === 'to read').length} to read. ${r.added} added, ${r.updated} updated.`
  } else if (looksLikeInterviews(text)) {
    const recs = fromInterviews(text)
    const r = importRecords(recs, 'interview sheet')
    return `Interviews: ${r.added} added, ${r.updated} updated.`
  } else if (looksLikeNetflix(text)) {
    const recs = fromNetflix(text)
    const r = importRecords(recs, 'Netflix viewing activity')
    return `Netflix: ${recs.filter(x => x.progress).length} series and ${recs.filter(x => !x.progress).length} movies. ${r.added} added, ${r.updated} updated.`
  } else if (looksLikeList(text)) {
    const recs = fromList(text)
    const r = importRecords(recs, name)
    return `${recs.filter(x => x.kind === 'watch').length} movies and shows, ${recs.filter(x => x.kind === 'game').length} games. ${r.added} added, ${r.updated} updated.`
  } else return 'This file is not one I know: try a Bookmory export, a Netflix viewing activity CSV, a list with a Title column, an interview sheet CSV or a Life Quest starter file.'
}

const IMPORT_HELP: Partial<Record<RecKind, string>> = {
  book: 'Books come from Bookmory: export a fresh CSV there (it saves to your Drive), then pick it here. Each import updates status, dates and ratings, adds new books, and keeps your reviews and chapter notes.',
  watch: "Pick Netflix's viewing activity CSV, or any list with a Title column and any of Type (movie, anime, series), Status, Date, Rating, Platform.",
  game: 'Pick any list with a Title column and any of Type (game), Status, Date, Rating, Platform.',
  writing: 'Pick your story library JSON: every story comes in with its chapters in full, its status and word counts.',
  interview: 'Pick your interview sheet saved as CSV.',
}

function Importer({ kind }: { kind: RecKind }) {
  const [msg, setMsg] = useState('')
  async function pick(file: File | undefined) {
    if (!file) return
    setMsg('Reading…')
    try { setMsg(importText(await file.text(), file.name)) }
    catch (e) { setMsg(`Couldn't read that file: ${(e as Error).message}`) }
  }
  return (
    <div className="imp">
      <h3>Import</h3>
      <p className="small">{IMPORT_HELP[kind] ?? 'Pick a Life Quest starter file, or add entries one by one above.'} Re-importing updates what's here; nothing is doubled.</p>
      <label className="b g filebtn">Choose a file<input type="file" accept=".csv,.json,text/csv,application/json" onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} /></label>
      <p className="small" role="status">{msg}</p>
    </div>
  )
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })
const titleOf = (name: string, text: string) => text.match(/^#\s+(.+)$/m)?.[1].trim() ?? name.replace(/\.(md|txt)$/i, '').replace(/[-_]+/g, ' ')

/** A story you are writing: every chapter in full, with words and status, readable and editable here. */
function Manuscript({ rec }: { rec: Rec }) {
  const [open, setOpen] = useState<string | null>(null)
  const [edit, setEdit] = useState<Chapter | null>(null)
  const [t, setT] = useState('')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const chs = rec.chapters ?? []
  const add = (e: FormEvent) => { e.preventDefault(); if (!t.trim() || !text.trim()) return; putChapters(rec.id, [{ title: t.trim(), text }]); setT(''); setText('') }
  async function files(list: FileList | null) {
    if (!list?.length) return
    const got = await Promise.all([...list].sort((a, b) => natural(a.name, b.name)).map(async f => { const x = await f.text(); return { title: titleOf(f.name, x), text: x } }))
    putChapters(rec.id, got)
    setMsg(`Saved ${got.length} chapter${got.length > 1 ? 's' : ''}, ${got.reduce((a, c) => a + words(c.text), 0).toLocaleString()} words.`)
  }
  return (
    <div className="chs ms">
      <h3>Chapters</h3>
      <p className="small">{chs.length} chapters, {chs.filter(c => c.done).length} done · {storyWords(rec).toLocaleString()} words{rec.total ? ` · ${chs.length} of ${rec.total} planned` : ''} · {rec.status} · updated {new Date(rec.updatedAt).toLocaleDateString()}</p>
      {!chs.length && rec.wc ? <p className="small">The text of this story is kept in your story chat; only its details are here.</p> : null}
      <ol>
        {chs.map(c => (
          <li key={c.id}>
            <input type="checkbox" className="cdone" checked={!!c.done} aria-label={`${c.title} done`} onChange={e => patchChapter(rec.id, c.id, { done: e.target.checked }, `${c.title} ${e.target.checked ? 'done' : 'reopened'}`)} />
            <button className="lnk" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}><b>{c.title}</b></button>
            <span className="small"> {words(c.text).toLocaleString()} words{c.lang ? ` · ${c.lang === 'ta' ? 'Tamil' : c.lang === 'en' ? 'English' : c.lang}` : ''}{c.status ? ` · ${c.status}` : ''}{c.done ? ' · done' : ''}{(rec.fixes ?? []).some(x => x.ch === c.title && !x.done) ? ` · ${(rec.fixes ?? []).filter(x => x.ch === c.title && !x.done).length} to improve` : ''}</span>
            {open === c.id && (edit?.id === c.id ? (
              <div className="lf">
                <textarea aria-label={`Text of ${c.title}`} rows={18} value={edit.text ?? ''} onChange={e => setEdit({ ...edit, text: e.target.value })} />
                <input aria-label="Chapter status" value={edit.status ?? ''} onChange={e => setEdit({ ...edit, status: e.target.value })} placeholder="Status, like needs polish" />
                <div className="row"><button className="b" onClick={() => { putChapters(rec.id, [{ title: c.title, text: edit.text ?? '', status: edit.status }]); setEdit(null) }}>Save chapter</button><button className="b g" onClick={() => setEdit(null)}>Cancel</button></div>
              </div>
            ) : (
              <div className="read">
                <div className="row"><button className="b g sm" onClick={() => setEdit(c)}>Edit</button><button className="b g sm" onClick={() => { if (confirm(`Remove ${c.title}?`)) removeChapter(rec.id, c.id) }}>Remove</button></div>
                <div className="prose" lang={c.lang}>{c.text || c.note || 'No text yet.'}</div>
                <Play rec={rec} ch={c} />
              </div>
            ))}
          </li>))}
      </ol>
      <form className="lf" onSubmit={add}>
        <label htmlFor={`mt-${rec.id}`}>New chapter title</label>
        <input id={`mt-${rec.id}`} value={t} onChange={e => setT(e.target.value)} />
        <label htmlFor={`mx-${rec.id}`}>Chapter text</label>
        <textarea id={`mx-${rec.id}`} rows={8} value={text} onChange={e => setText(e.target.value)} />
        <div className="row">
          <button className="b" type="submit">Add chapter</button>
          <label className="b g filebtn">Add chapter files<input type="file" multiple accept=".md,.txt,text/markdown,text/plain" onChange={e => { files(e.target.files); e.target.value = '' }} /></label>
          <span className="small" role="status">{msg}</span>
        </div>
      </form>
      <Fixes rec={rec} />
    </div>
  )
}
