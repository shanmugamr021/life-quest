// The master dashboard: every tracker and every channel in one view.
import { CONFIDANTS, KINDS, MOVED_KINDS, type RecKind } from './data'
import { useLife } from './store'
import { storyWords } from './Records'
import { CountUp, SectionHead } from './ui'

const daysAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)

export function Overview({ go }: { go: (k: RecKind) => void }) {
  const life = useLife()
  const recs = life.records ?? []
  const year = String(new Date().getFullYear())
  const tiles = KINDS.filter(k => !MOVED_KINDS.includes(k.id)).map(k => {
    const mine = recs.filter(r => r.kind === k.id)
    const done = mine.filter(r => k.done.includes(r.status))
    return { k, total: mine.length, done: done.length, thisYear: done.filter(r => (r.date ?? '').startsWith(year)).length, active: mine.filter(r => k.active.includes(r.status)) }
  })
  const line = (t: (typeof tiles)[number]) => {
    switch (t.k.id) {
      case 'writing': { const ch = recs.filter(r => r.kind === 'writing').reduce((a, r) => a + (r.chapters?.length ?? 0), 0); const w = recs.filter(r => r.kind === 'writing').reduce((a, r) => a + storyWords(r), 0); return `${t.active.length} in progress · ${ch} chapters · ${w.toLocaleString()} words · ${t.done} submitted` }
      case 'book': return `${t.done} finished · ${t.active.length} reading · ${t.total - t.done - t.active.length} to read`
      case 'interview': return `${t.done} attended · ${t.active.length} coming up`
      case 'project': return `${t.active.length} active · ${t.done} shipped`
      case 'cert': return `${t.done} earned · ${t.active.length} preparing`
      case 'workout': { const w = recs.filter(r => r.kind === 'workout' && r.status === 'done' && (Date.now() - new Date((r.date ?? '') + 'T00:00:00').getTime()) < 7 * 864e5).length; return `${w} in the last 7 days · ${life.gym?.days.length ?? 0}-day plan` }
      case 'event': return `${t.done} attended · ${t.active.length} planned`
      default: return `${t.done} done · ${t.active.length} on now`
    }
  }
  const week = life.log.filter(e => daysAgo(e.at) < 7)
  const chans = CONFIDANTS.map(c => {
    const all = life.log.filter(e => e.confidant === c.id)
    const last = all[all.length - 1]
    return { c, rank: life.conf[c.id] ?? 1, n7: week.filter(e => e.confidant === c.id).length, last }
  }).sort((a, b) => (b.last?.at ?? '').localeCompare(a.last?.at ?? ''))
  const quiet = chans.filter(x => !x.n7).length
  return (
    <section className="band ov" id="overview">
      <div className="wrap">
        <SectionHead title="Dashboard" sub="Every tracker and every channel in one view. Tap a tile to open it."
          figs={[{ label: 'records', n: recs.length }, { label: `done in ${year}`, n: tiles.reduce((a, t) => a + t.thisYear, 0) }, { label: 'things this week', n: week.length }, { label: 'quiet channels', n: quiet, tone: quiet > CONFIDANTS.length / 2 ? 'warn' : undefined }]} />
        <div className="tiles">
          {tiles.map(t => (
            <button key={t.k.id} className="tile rise" onClick={() => go(t.k.id)}>
              <CountUp className="big" n={t.k.id === 'project' || t.k.id === 'writing' ? t.active.length : t.done} />
              <b>{t.k.name}</b>
              <span className="small">{line(t)}</span>
              {t.thisYear > 0 && t.k.id !== 'project' && t.k.id !== 'writing' && <span className="yr">{t.thisYear} in {year}</span>}
              {t.active.slice(0, 2).map(r => <span key={r.id} className="now">{r.title}</span>)}
              {t.total > 0 && <span className="tbar" title={`${t.done} of ${t.total} done`}><i style={{ width: `${(t.done / t.total) * 100}%` }} /></span>}
            </button>))}
        </div>
        <h3 className="sub">Every channel this week</h3>
        <p className="small">{week.length} things recorded in the last 7 days. {quiet ? `${quiet} channels have been quiet.` : 'Every channel moved.'}</p>
        <div className="chan">
          {chans.map(x => (
            <div key={x.c.id} className={`ch rise ${x.n7 ? '' : 'q'}`}>
              <div className="r">{x.rank >= 10 ? 'MAX' : x.rank}</div>
              <div>
                <b>{x.c.name}</b>
                <span className="small">{x.n7 ? `${x.n7} this week` : 'Quiet this week'}{x.last ? ` · last ${daysAgo(x.last.at) === 0 ? 'today' : `${daysAgo(x.last.at)}d ago`}` : ''}</span>
                {x.last && <span className="lt">{x.last.text}</span>}
              </div>
            </div>))}
        </div>
      </div>
    </section>
  )
}
