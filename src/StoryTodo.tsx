// Story to-do: for each novel, the scenes and chapter tasks left, in order, played one by one until the draft is complete.
// The story you are working on gives its next scene to the story-writing to-do on your Today list.
import { useState } from 'react'
import { focusStory, queueAdd, queueRemove, queueTick, setStoryFocus, useLife } from './store'
import type { Rec } from './data'

export const chatOf = (url?: string) => url && /^https:\/\/claude\.ai\//.test(url) ? url : 'https://claude.ai/'

export function StoryTodo() {
  const life = useLife()
  const stories = (life.records ?? []).filter(r => r.kind === 'writing' && (r.queue?.length || !r.short))
  const focus = focusStory(life)
  if (!stories.length) return <p className="small">No stories yet. Import your story to-do file under Trackers.</p>
  const order = [...stories].sort((a, b) => Number(b.id === focus?.id) - Number(a.id === focus?.id))
  return (
    <div id="story-todo">
      <p className="small">Play one scene at a time in the story chat. On story-writing days the next scene of the story you're working on shows on your Today list, and ticking it there moves this list on.</p>
      {order.map(r => <Story key={r.id} r={r} on={r.id === focus?.id} />)}
    </div>
  )
}

function Story({ r, on }: { r: Rec; on: boolean }) {
  const q = r.queue ?? []
  const done = q.filter(x => x.done).length
  const next = q.find(x => !x.done)
  const [add, setAdd] = useState('')
  return (
    <div className={`grp sq ${on ? 'focus' : ''}`}>
      <h3 className="gh">{r.title}<span>{q.length ? `${done} of ${q.length} done` : 'no steps yet'}{on ? ' · working on this one' : ''}</span></h3>
      {q.length > 0 && <div className="bar sqb"><i style={{ width: `${Math.round(done / q.length * 100)}%` }} /></div>}
      {!on && q.some(x => !x.done) && <button className="b g sm" onClick={() => setStoryFocus(r.id)}>Work on this one</button>}
      <ol className="tdl sql">
        {q.map((x, i) => (
          <li key={x.id} className={`${x.done ? 'met' : ''} ${x === next ? 'nx' : ''}`}>
            <button className={`tk ${x.done ? 'on' : ''}`} aria-pressed={!!x.done} aria-label={`${x.title} done`} onClick={() => queueTick(r.id, x.id, !x.done)}>{x.done ? '✓' : ''}</button>
            <div className="tx"><b>{i + 1}. {x.title}</b>{x.done ? <span className="small">Done {x.done}</span> : x === next ? <span className="small">Next up</span> : null}</div>
            <div className="acts">
              {!x.done && <a className="b sm" href={chatOf(r.chat)} target="_blank" rel="noopener noreferrer">Play in story chat</a>}
              <button className="b g sm" aria-label={`Remove ${x.title}`} onClick={() => { if (confirm(`Remove "${x.title}" from the story to-do?`)) queueRemove(r.id, x.id) }}>Remove</button>
            </div>
          </li>))}
      </ol>
      <form className="row fix" onSubmit={e => { e.preventDefault(); queueAdd(r.id, add); setAdd('') }}>
        <label>Add a scene or task <input value={add} onChange={e => setAdd(e.target.value)} maxLength={200} /></label>
        <button className="b g">Add</button>
      </form>
    </div>
  )
}
