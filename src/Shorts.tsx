// Short stories collection: each short story with its contest, deadline, date sent and result, and the full text to read.
import { useState } from 'react'
import { words, type Rec } from './data'
import { Editor } from './Records'
import { useLife } from './store'
import { SectionHead } from './ui'
import { fmt, total } from './Writing'

export function Shorts({ embed }: { embed?: boolean } = {}) {
  const life = useLife()
  const [open, setOpen] = useState<string | null>(null)
  const [edit, setEdit] = useState(false)
  const list = (life.records ?? []).filter(r => r.kind === 'writing' && r.short)
    .sort((a, b) => (b.contest?.sent ?? b.contest?.deadline ?? '').localeCompare(a.contest?.sent ?? a.contest?.deadline ?? '') || a.title.localeCompare(b.title))
  const cur = list.find(r => r.id === open)
  const pick = (id: string | null) => { setOpen(id); setEdit(false); setTimeout(() => document.getElementById('short-open')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }
  const figs = [{ label: 'stories', n: list.length }, { label: 'sent', n: list.filter(r => r.contest?.sent).length }, { label: 'awaiting result', n: list.filter(r => r.contest?.sent && !r.contest.result).length, tone: 'warn' as const }]
  const body = <>
        {embed ? <p className="small">{figs.map(f => `${f.n} ${f.label}`).join(' · ')}</p>
          : <SectionHead title="Short stories" sub="Your short stories collection: where each one went, the result, and the full story." figs={figs} />}
        <div className="shelf">
          {list.map((r, i) => <Card key={r.id} r={r} i={i} on={open === r.id} onClick={() => pick(open === r.id ? null : r.id)} />)}
          <button className="sc ss add" onClick={() => pick('new')}><b>+ Add a short story</b><span className="scl">Title, contest, dates and the text</span></button>
        </div>
        {open === 'new' && <div id="short-open" className="sopen"><Editor kind="writing" short onDone={() => setOpen(null)} /></div>}
        {cur && (
          <article id="short-open" className="sopen">
            <h3>{cur.title}</h3>
            <dl className="meta">
              <dt>Contest</dt><dd>{cur.contest?.name ?? 'Not entered'}</dd>
              {cur.contest?.deadline && <><dt>Deadline</dt><dd>{fmt(cur.contest.deadline)}</dd></>}
              <dt>Sent</dt><dd>{cur.contest?.sent ? `${fmt(cur.contest.sent)}${cur.contest.to ? ` to ${cur.contest.to}` : ''}` : 'Not sent yet'}</dd>
              <dt>Result</dt><dd>{cur.contest?.result || (cur.contest?.sent ? 'Awaiting result' : '–')}</dd>
              <dt>Status</dt><dd>{cur.status}{cur.sub ? ` · ${cur.sub}` : ''}</dd>
              <dt>Length</dt><dd>{total(cur).toLocaleString()} words</dd>
            </dl>
            {(cur.chapters ?? []).length ? (cur.chapters ?? []).map(c => (
              <div key={c.id} className="part">
                {(cur.chapters ?? []).length > 1 && <h4>{c.title} <span className="small">{words(c.text).toLocaleString()} words</span></h4>}
                <div className="prose full" lang={c.lang}>{c.text || 'No text yet.'}</div>
              </div>)) : <p className="small">No text here yet. Use Edit to add it.</p>}
            <div className="row"><button className="b" onClick={() => setEdit(!edit)} aria-expanded={edit}>{edit ? 'Close editing' : 'Edit details, text and to-improve list'}</button></div>
            {edit && <Editor kind="writing" rec={cur} onDone={() => setEdit(false)} />}
          </article>)}
  </>
  if (embed) return <div id="shorts">{body}</div>
  return (
    <section className="band" id="shorts">
      <div className="wrap">{body}</div>
    </section>
  )
}

function Card({ r, i, on, onClick }: { r: Rec; i: number; on: boolean; onClick: () => void }) {
  const c = r.contest
  return (
    <button className={`sc ss tilt ${on ? 'on' : ''}`} style={{ '--i': i } as React.CSSProperties} onClick={onClick} aria-expanded={on}>
      <span className="sct"><b>{r.title}</b><span className={`st ${r.status === 'submitted' || r.status === 'published' ? 'd' : 'a'}`}>{r.status}</span></span>
      <span className="scl">{c?.name ?? 'No contest yet'}</span>
      {c?.deadline && <span className="scl">Deadline <b>{fmt(c.deadline)}</b></span>}
      {c?.sent ? <span className="scl">Sent <b>{fmt(c.sent)}</b>{c.to ? ` to ${c.to}` : ''}</span> : c ? <span className="scl">Not sent yet</span> : null}
      <span className="scl">Result <b>{c?.result || (c?.sent ? 'awaiting result' : 'not entered')}</b></span>
      <span className="scl">{total(r).toLocaleString()} words{(r.fixes ?? []).some(f => !f.done) ? ` · ${(r.fixes ?? []).filter(f => !f.done).length} to improve` : ''}</span>
    </button>
  )
}
