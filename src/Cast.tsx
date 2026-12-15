// Story cast: characters from your own stories, ranked like confidants. A character ranks up with the scenes
// you play with them in the story chat and the chapters they appear in. Romance arcs are between a story's own characters.
import { useState } from 'react'
import { SectionHead } from './ui'
import type { Cast as CastT } from './data'
import { castRank, castStory, playScene, removeCast, saveCast, useLife } from './store'

const chatOf = (url?: string) => url && /^https:\/\/claude\.ai\//.test(url) ? url : 'https://claude.ai/'

export function Cast() {
  const life = useLife()
  const cast = life.cast ?? []
  const [edit, setEdit] = useState<CastT | 'new' | null>(null)
  const stories = (life.records ?? []).filter(r => r.kind === 'writing')
  const groups = new Map<string, CastT[]>()
  for (const c of cast) { const k = castStory(life, c)?.title ?? c.story; groups.set(k, [...(groups.get(k) ?? []), c]) }
  const ranks = cast.map(c => castRank(life, c).rank)
  return (
    <section className="band" id="cast">
      <div className="wrap">
        <SectionHead title="Story cast" sub={cast.length ? 'Characters from your own stories. Each played scene and each chapter they appear in moves them toward the next rank.' : 'No characters yet. Import your Story cast file under Trackers, or add one here.'}
          figs={cast.length ? [{ label: 'characters', n: cast.length }, { label: 'average rank', n: Math.round(ranks.reduce((a, b) => a + b, 0) / ranks.length) }, { label: 'scenes played', n: cast.reduce((a, c) => a + c.scenes.length, 0) }, { label: 'romance arcs', n: Math.floor(cast.filter(c => c.pair && cast.some(x => x.id === c.pair)).length / 2) }] : []} />
        {[...groups].map(([story, cs]) => (
          <div key={story} className="grp">
            <h3 className="gh">{story}<span>{cs.length} characters</span></h3>
            <div className="cg cast">
              {cs.map(c => <Card key={c.id} c={c} edit={() => setEdit(c)} />)}
            </div>
          </div>))}
        {edit ? <CastForm c={edit === 'new' ? undefined : edit} stories={stories.map(r => ({ id: r.id, title: r.title }))} cast={cast} close={() => setEdit(null)} />
          : <button className="b" onClick={() => setEdit('new')}>Add a character</button>}
      </div>
    </section>
  )
}

function Card({ c, edit }: { c: CastT; edit: () => void }) {
  const life = useLife()
  const k = castRank(life, c)
  const rec = castStory(life, c)
  const pair = c.pair ? life.cast?.find(x => x.id === c.pair) : undefined
  const [play, setPlay] = useState(false)
  const [note, setNote] = useState('')
  const last = c.scenes[c.scenes.length - 1]
  return (
    <div className="cf cc rise">
      <div className={`n ${k.rank >= 10 ? 'max' : ''}`}>{k.rank >= 10 ? 'MAX' : k.rank}</div>
      <div className="cx">
        <b>{c.name}{c.alt && c.alt !== c.name ? <span className="alt"> {c.alt}</span> : null}</b>
        <span className="ar">{c.role ? `${c.role} · ` : ''}rank {k.rank} of 10</span>
        <div className="bar"><i style={{ width: `${k.rank * 10}%` }} /></div>
        <span className="small">{k.chapters} {k.chapters === 1 ? 'chapter' : 'chapters'} · {k.scenes} {k.scenes === 1 ? 'scene' : 'scenes'} played{k.rank < 10 ? ` · next rank in ${k.next} ${k.next === 1 ? 'point' : 'points'}` : ''}{last ? ` · last scene ${last.at}` : ''}</span>
        {pair && <span className="tag rom">Romance arc with {pair.name}</span>}
        {c.arc && <p className="arc">{c.arc}</p>}
        <div className="acts">
          <a className="b sm" href={chatOf(rec?.chat)} target="_blank" rel="noopener noreferrer">Open story chat</a>
          <button className="b g sm" aria-expanded={play} onClick={() => setPlay(!play)}>Played a scene</button>
          <button className="b g sm" aria-label={`Edit ${c.name}`} onClick={edit}>Edit</button>
        </div>
        {play && <form className="row fix" onSubmit={e => { e.preventDefault(); playScene(c.id, note); setNote(''); setPlay(false) }}>
          <label>What happened, or the choice you made (optional) <input value={note} onChange={e => setNote(e.target.value)} maxLength={500} /></label>
          <button className="b">Save scene</button>
        </form>}
      </div>
    </div>
  )
}

function CastForm({ c, stories, cast, close }: { c?: CastT; stories: { id: string; title: string }[]; cast: CastT[]; close: () => void }) {
  const [name, setName] = useState(c?.name ?? '')
  const [alt, setAlt] = useState(c?.alt ?? '')
  const [story, setStory] = useState(c?.story ?? stories[0]?.id ?? '')
  const [role, setRole] = useState(c?.role ?? '')
  const [arc, setArc] = useState(c?.arc ?? '')
  const [pair, setPair] = useState(c?.pair ?? '')
  const sameStory = (x: CastT) => x.id !== c?.id && (x.story === story || stories.find(s => s.id === story)?.title === x.story || stories.find(s => s.title === story)?.id === x.story)
  return (
    <form className="ed tdf" onSubmit={e => { e.preventDefault(); if (!name.trim() || !story) return; saveCast({ id: c?.id, name: name.trim(), alt: alt.trim() || undefined, story, role: role.trim() || undefined, arc: arc.trim() || undefined, pair: pair || undefined }); close() }}>
      <div className="row">
        <label>Name <input value={name} onChange={e => setName(e.target.value)} required /></label>
        <label>Tamil name <input value={alt} onChange={e => setAlt(e.target.value)} placeholder="optional" /></label>
      </div>
      <div className="row">
        <label>Story <select value={story} onChange={e => { setStory(e.target.value); setPair('') }}>{stories.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}{story && !stories.some(s => s.id === story) && <option value={story}>{story}</option>}</select></label>
        <label>Role <input value={role} onChange={e => setRole(e.target.value)} placeholder="optional" /></label>
        <label>Romance arc with <select value={pair} onChange={e => setPair(e.target.value)}><option value="">nobody</option>{cast.filter(sameStory).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      </div>
      <label>Arc note <textarea value={arc} onChange={e => setArc(e.target.value)} rows={3} maxLength={1000} /></label>
      <div className="row">
        <button className="b">Save</button><button type="button" className="b g" onClick={close}>Cancel</button>
        {c && <button type="button" className="b g" onClick={() => { if (confirm(`Remove ${c.name} from your story cast?`)) { removeCast(c.id); close() } }}>Remove</button>}
      </div>
    </form>
  )
}
