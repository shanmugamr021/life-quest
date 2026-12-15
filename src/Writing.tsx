// My writing: the desk (what's pending per story, the short stories shelf), the to-improve list and scene roleplay.
import { useState, type FormEvent } from 'react'
import { words, type Chapter, type Rec } from './data'
import { addPlay, editFix, today } from './store'

const SESSIONS = 3 // writing sessions a week
const total = (r: Rec) => (r.chapters ?? []).reduce((a, c) => a + words(c.text), 0) || r.wc || 0
const fmt = (d?: string) => d ? new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''

/** What is left on a story: chapters done and left, words against the target, and the weekly pace to finish on time. */
export function pending(r: Rec, now = today()) {
  const chs = r.chapters ?? []
  const planned = Math.max(r.total ?? 0, chs.length)
  const done = chs.filter(c => c.done).length
  const w = total(r)
  const left = r.target ? Math.max(0, r.target - w) : 0
  const days = r.due ? (new Date(r.due + 'T00:00').getTime() - new Date(now + 'T00:00').getTime()) / 864e5 : 0
  const weeks = r.due ? Math.max(1, days / 7) : 0
  const perWeek = r.target && r.due && left ? Math.ceil(left / weeks / 50) * 50 : 0
  return { planned, done, chLeft: planned - done, words: w, left, perWeek, perSession: perWeek ? Math.ceil(perWeek / SESSIONS / 10) * 10 : 0, late: !!r.due && days < 0 && left > 0, fixes: (r.fixes ?? []).filter(f => !f.done).length }
}

/** The desk above the list: one card per long story with what's pending, and the short stories shelf. */
export function Desk({ recs, onOpen }: { recs: Rec[]; onOpen: (id: string) => void }) {
  if (!recs.length) return null
  const order = (r: Rec) => ['drafting', 'revising', 'idea', 'submitted', 'published', 'parked'].indexOf(r.status)
  const long = recs.filter(r => !r.short).sort((a, b) => order(a) - order(b) || total(b) - total(a))
  const short = recs.filter(r => r.short).sort((a, b) => (b.contest?.sent ?? b.contest?.deadline ?? '').localeCompare(a.contest?.sent ?? a.contest?.deadline ?? ''))
  return (
    <div className="desk">
      {long.length > 0 && <>
        <h3>Stories in progress</h3>
        <div className="shelf">
          {long.map((r, i) => { const p = pending(r); return (
            <button key={r.id} className="sc tilt" style={{ '--i': i } as React.CSSProperties} onClick={() => onOpen(r.id)}>
              <span className="sct"><b>{r.title}</b><span className="st a">{r.status}</span></span>
              <span className="scl">Chapters <b>{p.done} done</b> · {p.chLeft} left of {p.planned}</span>
              <span className="scl">Words <b>{p.words.toLocaleString()}</b>{r.target ? ` of ${r.target.toLocaleString()}` : ''}</span>
              {r.target ? <span className="pb"><i style={{ width: `${Math.min(100, (p.words / r.target) * 100)}%` }} /></span> : null}
              <span className={`scp ${p.late ? 'late' : ''}`}>{!r.target ? 'Set a word target to see what is left.'
                : !p.left ? 'Word target reached.'
                : !r.due ? `${p.left.toLocaleString()} words to go. Set a finish date to see your weekly pace.`
                : p.late ? `${p.left.toLocaleString()} words to go; the finish date ${fmt(r.due)} has passed.`
                : `${p.perWeek.toLocaleString()} words a week to finish by ${fmt(r.due)}, about ${p.perSession.toLocaleString()} a session at ${SESSIONS} a week.`}</span>
              {p.fixes > 0 && <span className="scf">{p.fixes} to improve</span>}
            </button>) })}
        </div>
      </>}
      {short.length > 0 && <>
        <h3>Short stories</h3>
        <div className="shelf">
          {short.map((r, i) => { const c = r.contest; const p = pending(r); return (
            <button key={r.id} className="sc ss tilt" style={{ '--i': i } as React.CSSProperties} onClick={() => onOpen(r.id)}>
              <span className="sct"><b>{r.title}</b><span className={`st ${r.status === 'submitted' || r.status === 'published' ? 'd' : 'a'}`}>{r.status}</span></span>
              <span className="scl">{c?.name ?? 'No contest yet'}</span>
              {c?.deadline && <span className="scl">Deadline <b>{fmt(c.deadline)}</b></span>}
              {c?.sent ? <span className="scl">Sent <b>{fmt(c.sent)}</b>{c.to ? ` to ${c.to}` : ''}</span> : c ? <span className="scl">Not sent yet</span> : null}
              <span className="scl">Result <b>{c?.result || (c?.sent ? 'awaiting result' : 'not entered')}</b></span>
              <span className="scl">{p.words.toLocaleString()} words{p.fixes ? ` · ${p.fixes} to improve` : ''}</span>
            </button>) })}
        </div>
      </>}
    </div>
  )
}

/** Play a scene in the story chat, then paste back what you wrote and keep it with the chapter. */
export function Play({ rec, ch }: { rec: Rec; ch: Chapter }) {
  const [t, setT] = useState('')
  const [msg, setMsg] = useState('')
  const [show, setShow] = useState(false)
  const chat = rec.chat && /^https:\/\/claude\.ai\//.test(rec.chat) ? rec.chat : 'https://claude.ai/'
  const line = `Let's play a scene from ${rec.title}, ${ch.title}.`
  const save = (e: FormEvent) => { e.preventDefault(); if (!t.trim()) return; addPlay(rec.id, ch.id, t); setT(''); setMsg('Saved with this chapter.') }
  return (
    <div className="play">
      <div className="row">
        <a className="b sm" href={chat} target="_blank" rel="noopener noreferrer" onClick={() => { navigator.clipboard?.writeText(line).then(() => setMsg('Copied a first line to paste in the chat.'), () => {}) }}>Play this scene</a>
        <button className="b g sm" onClick={() => setShow(!show)} aria-expanded={show}>Paste back what you wrote{ch.plays?.length ? ` (${ch.plays.length} saved)` : ''}</button>
        <span className="small" role="status">{msg}</span>
      </div>
      {show && <>
        <form className="lf" onSubmit={save}>
          <label htmlFor={`pl-${ch.id}`}>Your roleplay take on this scene</label>
          <textarea id={`pl-${ch.id}`} rows={6} value={t} onChange={e => setT(e.target.value)} />
          <div className="row"><button className="b" type="submit">Save take</button></div>
        </form>
        {(ch.plays ?? []).slice().reverse().map(p => (
          <details key={p.at} className="take"><summary>Take from {new Date(p.at).toLocaleString()}</summary><div className="prose">{p.text}</div></details>))}
      </>}
    </div>
  )
}

/** Things to improve in a story, each optionally tied to a chapter; add, tick and remove. */
export function Fixes({ rec }: { rec: Rec }) {
  const [t, setT] = useState('')
  const [ch, setCh] = useState('')
  const [all, setAll] = useState(false)
  const list = rec.fixes ?? []
  const open = list.filter(f => !f.done)
  const add = (e: FormEvent) => { e.preventDefault(); if (!t.trim()) return; editFix(rec.id, { add: { text: t, ch } }); setT('') }
  return (
    <div className="fixes">
      <h3>To improve <span className="small">{open.length} open · {list.length - open.length} fixed</span></h3>
      <ul>
        {(all ? list : open).map(f => (
          <li key={f.id} className={f.done ? 'done' : ''}>
            <input type="checkbox" checked={f.done} aria-label={`Fixed: ${f.text}`} onChange={() => editFix(rec.id, { toggle: f.id })} />
            <span>{f.ch && <span className="tag">{f.ch}</span>}{f.text}</span>
            <button className="x sm" aria-label={`Remove ${f.text}`} onClick={() => editFix(rec.id, { remove: f.id })}>×</button>
          </li>))}
        {!list.length && <li className="small">Nothing on the list yet.</li>}
      </ul>
      {list.length > open.length && <button className="b g sm" onClick={() => setAll(!all)}>{all ? 'Hide fixed' : 'Show fixed'}</button>}
      <form className="lf" onSubmit={add}>
        <div className="two">
          <div><label htmlFor={`fx-${rec.id}`}>Something to improve</label><input id={`fx-${rec.id}`} value={t} onChange={e => setT(e.target.value)} /></div>
          <div><label htmlFor={`fc-${rec.id}`}>Chapter</label><select id={`fc-${rec.id}`} value={ch} onChange={e => setCh(e.target.value)}><option value="">Whole story</option>{(rec.chapters ?? []).map(c => <option key={c.id}>{c.title}</option>)}</select></div>
        </div>
        <div className="row"><button className="b" type="submit">Add to the list</button></div>
      </form>
    </div>
  )
}
