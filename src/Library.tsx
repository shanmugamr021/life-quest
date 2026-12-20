// Story library: every story you have, with a short summary, where it stands, and a link to its folder in your Google Drive.
// The story files stay in your Drive; Life Quest keeps only the summary and the link.
import { useState } from 'react'
import type { Rec } from './data'
import { useLife } from './store'

/** Only Google Drive and Docs addresses open from the library. */
export const driveLink = (u?: string) => u && /^https:\/\/(drive|docs)\.google\.com\//.test(u) ? u : undefined

export function Library() {
  const life = useLife()
  const [q, setQ] = useState('')
  const list = (life.records ?? []).filter(r => r.kind === 'writing' && (r.summary || r.drive))
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title))
  const t = q.trim().toLowerCase()
  const shown = t ? list.filter(r => [r.title, r.sub, r.state, r.summary].some(x => x?.toLowerCase().includes(t))) : list
  if (!list.length) return <p className="small">No stories in the library yet. Import the story library file to see every story with its summary and Drive folder.</p>
  return (
    <div className="lib">
      <p className="small">{list.length} stories and story groups. Each one opens its folder in your Google Drive, where the full files are kept privately.</p>
      <label className="small" htmlFor="lib-q">Search the library</label>
      <input id="lib-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Title, language or a word from the summary" />
      <ul className="libl">
        {shown.map(r => <Item key={r.id} r={r} />)}
      </ul>
      {!shown.length && <p className="small">Nothing matches “{q}”.</p>}
    </div>
  )
}

function Item({ r }: { r: Rec }) {
  const href = driveLink(r.drive)
  return (
    <li className="libi">
      <div className="libh">
        <b lang={/[\u0B80-\u0BFF]/.test(r.title) ? 'ta' : undefined}>{r.title}</b>
        <span className="lst">{r.status}</span>
      </div>
      <span className="small">{[r.short ? 'Short' : 'Long', r.sub, r.state].filter(Boolean).join(' · ')}</span>
      {r.summary && <p>{r.summary}</p>}
      {href && <a className="b sm" href={href} target="_blank" rel="noopener noreferrer">Open in Drive</a>}
    </li>
  )
}
