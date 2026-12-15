// The one record of everything: kept per Google account in this browser, and mirrored to Drive by sync/driveSync.ts.
import { useSyncExternalStore } from 'react'
import { CONFIDANTS, type Cast, type Rec as RecT, kindInfo, seed, STATS, type AgendaItem, type Chapter, type Entry, type EntryKind, type GymDay, type GymPlan, type Per, type Routine, type SleepDay, type JournalDay, type Life, type Objective, type Rec, type RecKind, type StatId } from './data'

const KEY = (sub: string) => `life-quest-data-v1-${sub}`
let sub = ''
let life: Life = seed()
let undoStack: string[] = []
const listeners = new Set<() => void>()
const changeListeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export const useLife = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => life)
export const canUndo = () => undoStack.length > 0
/** Called after every change the player makes (Drive sync listens here). */
export const onLifeChange = (fn: () => void) => { changeListeners.add(fn); return () => { changeListeners.delete(fn) } }

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const persist = () => { try { localStorage.setItem(KEY(sub), JSON.stringify(life)) } catch { /* ignore */ } }

export function loadForUser(id: string) {
  sub = id
  undoStack = []
  try { const raw = localStorage.getItem(KEY(id)); life = raw ? normalise(JSON.parse(raw) as Life) : seed() } catch { life = seed() }
  emit()
}

function normalise(l: Life): Life {
  const s = seed()
  return { ...s, ...l, stats: { ...s.stats, ...l.stats }, conf: { ...s.conf, ...l.conf }, log: l.log ?? [], records: l.records ?? [], story: l.story ?? s.story, agenda: l.agenda ?? s.agenda }
}

/** Every change goes through here: it records an entry in the activity log, saves, and tells Drive sync. */
function change(kind: EntryKind, text: string, fn: (l: Life) => void, extra: Partial<Entry> = {}) {
  undoStack.push(JSON.stringify(life))
  if (undoStack.length > 30) undoStack.shift()
  const next = structuredClone(life)
  fn(next)
  next.log.push({ id: uid(), at: new Date().toISOString(), kind, text, ...extra })
  next.updatedAt = Date.now()
  life = next
  persist(); emit(); changeListeners.forEach(f => f())
}

export function undo() {
  const prev = undoStack.pop()
  if (!prev) return
  const before = JSON.parse(prev) as Life
  life = { ...before, updatedAt: Date.now(), log: [...before.log, { id: uid(), at: new Date().toISOString(), kind: 'system', text: 'Undid the last change' }] }
  persist(); emit(); changeListeners.forEach(f => f())
}

const statName = (id: StatId) => STATS.find(s => s.id === id)?.name ?? id
const confName = (id: string) => CONFIDANTS.find(c => c.id === id)?.name ?? id

function bump(l: Life, id: StatId, dir: 1 | -1) {
  const v = l.stats[id]
  if (dir > 0) { if (v.rank >= 5) return; v.pts++; if (v.pts >= 10) { v.rank++; v.pts = 0 } }
  else if (v.pts > 0) v.pts--
  else if (v.rank > 1) { v.rank--; v.pts = 9 }
}

export function statPoint(id: StatId, dir: 1 | -1) {
  const before = life.stats[id].rank
  const probe = structuredClone(life)
  bump(probe, id, dir)
  const after = probe.stats[id].rank
  const text = `${statName(id)} ${dir > 0 ? '+1' : '−1'} point` + (after !== before ? ` · rank ${before} → ${after}` : '')
  change('stat', text, l => bump(l, id, dir), { stat: id })
}

export function confRank(id: string, dir: 1 | -1) {
  const r = life.conf[id] ?? 1
  const n = Math.min(10, Math.max(1, r + dir))
  if (n === r) return
  change('confidant', `${confName(id)} rank ${r} → ${n}`, l => { l.conf[id] = n }, { confidant: id })
}

export function toggleObjective(id: string, done: boolean) {
  const o = life.story.find(x => x.id === id)
  if (!o) return
  change('story', `${done ? 'Cleared' : 'Reopened'}: ${o.title}`, l => {
    const t = l.story.find(x => x.id === id)!
    t.done = done; t.doneAt = done ? new Date().toISOString().slice(0, 10) : undefined
  })
}

export function addObjective(title: string, detail: string, boss = false) {
  const o: Objective = { id: uid(), title, detail, done: false, boss }
  change('story', `New objective: ${title}`, l => { const i = l.story.findIndex(x => x.boss); i >= 0 && !boss ? l.story.splice(i, 0, o) : l.story.push(o) })
}

export function removeObjective(id: string) {
  const o = life.story.find(x => x.id === id)
  if (o) change('story', `Removed objective: ${o.title}`, l => { l.story = l.story.filter(x => x.id !== id) })
}

export function addAgenda(item: Omit<AgendaItem, 'id'>) {
  change('agenda', `Added to calendar: ${item.date} ${item.time} ${item.title}`, l => { l.agenda.push({ ...item, id: uid() }) })
}

export function removeAgenda(id: string) {
  const a = life.agenda.find(x => x.id === id)
  if (a) change('agenda', `Removed from calendar: ${a.date} ${a.time} ${a.title}`, l => { l.agenda = l.agenda.filter(x => x.id !== id) })
}

/** A daily log entry: what you did, which stat it built, which confidant, how long and a note. +1 point to the stat. */
export function logActivity(e: { text: string; stat: StatId; confidant?: string; minutes?: number; note?: string }) {
  change('log', e.text.slice(0, 300), l => bump(l, e.stat, 1), { stat: e.stat, confidant: e.confidant || undefined, minutes: e.minutes || undefined, note: e.note?.slice(0, 1000) || undefined })
}

export function completion(l: Life) {
  const s = STATS.reduce((a, x) => a + l.stats[x.id].rank, 0) / (STATS.length * 5)
  const c = CONFIDANTS.reduce((a, x) => a + (l.conf[x.id] ?? 1), 0) / (CONFIDANTS.length * 10)
  const o = l.story.length ? l.story.filter(x => x.done).length / l.story.length : 0
  return Math.round(((s + c + o) / 3) * 100)
}

/** For Drive: the whole record as JSON. */
export const lifeSnapshot = () => JSON.stringify(life, null, 1)

/** The activity log as CSV, so it opens in Google Sheets. */
export function logCsv() {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = life.log.map(e => [e.at, e.kind, e.text, e.stat ? statName(e.stat) : '', e.confidant ? confName(e.confidant) : '', e.minutes ?? '', e.note ?? ''].map(q).join(','))
  return ['When,Kind,What,Stat,Life area,Minutes,Note', ...rows].join('\n')
}

/** Merge the Drive copy into ours: the newer record wins, and log entries from both are kept. */
export function mergeLife(raw: string) {
  let remote: Life
  try { remote = normalise(JSON.parse(raw) as Life) } catch { return }
  const base = remote.updatedAt > life.updatedAt ? remote : life
  const seen = new Set<string>()
  const log = [...life.log, ...remote.log].filter(e => (seen.has(e.id) ? false : (seen.add(e.id), true))).sort((a, b) => a.at.localeCompare(b.at))
  const applied = [...new Set([...(life.journal?.applied ?? []), ...(remote.journal?.applied ?? [])])]
  const j = base.journal ?? life.journal ?? remote.journal
  const recs = new Map<string, Rec>()
  for (const r of [...(life.records ?? []), ...(remote.records ?? [])]) { const o = recs.get(r.id); if (!o || r.updatedAt > o.updatedAt) recs.set(r.id, r) }
  const removed = new Set(log.filter(e => e.kind === 'record' && e.note?.startsWith('removed:')).map(e => e.note!.slice(8)))
  const rts = new Map<string, Routine>()
  for (const r of [...(life.routines ?? []), ...(remote.routines ?? [])]) { const o = rts.get(r.id); if (!o || r.updatedAt > o.updatedAt) rts.set(r.id, r) }
  const gone = new Set(log.filter(e => e.note?.startsWith('todo-removed:')).map(e => e.note!.slice(13)))
  const gym = (life.gym?.updatedAt ?? 0) >= (remote.gym?.updatedAt ?? 0) ? life.gym ?? remote.gym : remote.gym
  const sleep: Record<string, SleepDay> = { ...remote.sleep }
  for (const [d, v] of Object.entries(life.sleep ?? {})) if (!sleep[d] || v.updatedAt >= sleep[d].updatedAt) sleep[d] = v
  life = { ...base, log, records: [...recs.values()].filter(r => !removed.has(r.id)), gym, routines: [...rts.values()].filter(r => !gone.has(r.id)), sleep, journal: j ? { ...j, applied } : undefined }
  persist(); emit()
}

export const getJournalFile = () => life.journal?.fileId ?? ''
export function setJournalFile(fileId: string, name: string) {
  change('journal', `Linked the journal file ${name}`, l => { l.journal = { fileId, name, applied: l.journal?.applied ?? [] } })
}

/** Apply each journal day once: its stat points and confidant steps, each recorded in the activity log. */
export function applyJournal(days: JournalDay[]) {
  const applied = new Set(life.journal?.applied ?? [])
  const fresh = days.filter(d => !applied.has(d.date)).sort((a, b) => a.date.localeCompare(b.date))
  if (!fresh.length || !life.journal) return
  undoStack.push(JSON.stringify(life))
  const next = structuredClone(life)
  const at = new Date().toISOString()
  for (const d of fresh) {
    next.log.push({ id: uid(), at, kind: 'journal', text: `Journal ${d.date}: ${(d.summary ?? 'day recorded').slice(0, 300)}` })
    for (const it of (d.items ?? []).slice(0, 40)) {
      if (!it?.text) continue
      const c = findConf(it.area)
      next.log.push({ id: uid(), at: /^\d{4}-\d\d-\d\d$/.test(d.date) ? `${d.date}T12:00:00.000Z` : at, kind: 'journal', text: String(it.text).slice(0, 300), confidant: c, note: c ? undefined : it.area })
    }
    for (const r of (d.records ?? []).slice(0, 60)) upsertInto(next, r, at, `journal ${d.date}`)
    for (const t of (d.todo ?? []).slice(0, 30)) { const r = findRoutine(next, String(t)); if (r && /^\d{4}-\d\d-\d\d$/.test(d.date) && !r.done.includes(d.date)) tickInto(next, r, d.date, true, `journal ${d.date}`) }
    for (const p of d.points ?? []) {
      if (!STATS.some(s => s.id === p.stat)) continue
      const n = Math.min(3, Math.max(1, Math.round(p.n ?? 1)))
      for (let i = 0; i < n; i++) bump(next, p.stat, 1)
      next.log.push({ id: uid(), at, kind: 'journal', text: `${statName(p.stat)} +${n} from journal ${d.date}${p.why ? `: ${String(p.why).slice(0, 200)}` : ''}`, stat: p.stat })
    }
    for (const c of d.confidants ?? []) {
      if (!CONFIDANTS.some(x => x.id === c.id)) continue
      const step = Math.min(1, Math.max(-1, Math.round(c.step ?? 1)))
      const r = next.conf[c.id] ?? 1
      next.conf[c.id] = Math.min(10, Math.max(1, r + step))
      if (next.conf[c.id] !== r) next.log.push({ id: uid(), at, kind: 'journal', text: `${confName(c.id)} rank ${r} → ${next.conf[c.id]} from journal ${d.date}${c.why ? `: ${String(c.why).slice(0, 200)}` : ''}`, confidant: c.id })
    }
    next.journal!.applied.push(d.date)
  }
  next.updatedAt = Date.now()
  life = next
  persist(); emit(); changeListeners.forEach(f => f())
}

// ---------- Trackers ----------

const findConf = (area?: string) => {
  if (!area) return undefined
  const a = area.toLowerCase()
  return CONFIDANTS.find(c => c.id === a || c.name.toLowerCase() === a || c.name.toLowerCase().includes(a) || a.includes(c.name.toLowerCase()))?.id
}
const isDone = (k: RecKind, st: string) => kindInfo(k).done.includes(st)
const recKey = (r: { kind: RecKind; title: string; date?: string }) => `${r.kind}|${r.title.trim().toLowerCase()}${r.kind === 'interview' || r.kind === 'event' ? '|' + (r.date ?? '') : ''}`
/** Match by id first; else by kind and title (and author for books, when both sides have one). */
function findRec(list: Rec[], inp: Partial<Rec> & { kind: RecKind; title: string }) {
  if (inp.id) { const byId = list.find(r => r.id === inp.id); if (byId) return byId }
  const key = recKey(inp)
  const sub = inp.sub?.trim().toLowerCase()
  return list.find(r => recKey(r) === key && (r.kind !== 'book' || !sub || !r.sub || r.sub.trim().toLowerCase() === sub))
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Add or update one record inside a draft life. A record that becomes done earns +1 to its stat. */
function upsertInto(l: Life, inp: Partial<Rec> & { kind: RecKind; title: string; chapter?: { title: string; note?: string } }, at: string, from: string) {
  if (!inp.kind || !inp.title || !(['writing', 'book', 'watch', 'game', 'workout', 'interview', 'event', 'project', 'cert'] as string[]).includes(inp.kind)) return
  const info = kindInfo(inp.kind)
  l.records ??= []
  const old = findRec(l.records, inp)
  const clean: Partial<Rec> = {}
  for (const f of ['sub', 'status', 'date', 'start', 'review', 'notes', 'tags'] as const) if (typeof inp[f] === 'string') clean[f] = (inp[f] as string).slice(0, f === 'review' || f === 'notes' ? 4000 : 200)
  for (const f of ['rating', 'progress', 'total'] as const) if (typeof inp[f] === 'number' && isFinite(inp[f] as number)) clean[f] = inp[f] as number
  if (clean.rating !== undefined) clean.rating = Math.min(5, Math.max(0, clean.rating))
  if (clean.status && !info.statuses.includes(clean.status)) delete clean.status
  if (!old) {
    const r: Rec = { id: inp.id ?? uid(), kind: inp.kind, title: inp.title.slice(0, 200), status: clean.status ?? info.statuses[0], ...clean, chapters: [], updatedAt: Date.now() }
    if (inp.chapter?.title) r.chapters!.push({ id: uid(), title: inp.chapter.title.slice(0, 200), note: inp.chapter.note?.slice(0, 2000), at: r.date ?? at.slice(0, 10) })
    l.records.push(r)
    l.log.push({ id: uid(), at, kind: 'record', text: `${info.name}: added ${r.title} (${r.status})${from ? ` from ${from}` : ''}`, confidant: info.conf })
    if (isDone(r.kind, r.status) && from.startsWith('journal')) { bump(l, info.stat, 1) }
    return
  }
  const was = old.status
  Object.assign(old, clean, { updatedAt: Date.now() })
  if (inp.chapter?.title) { old.chapters ??= []; old.chapters.push({ id: uid(), title: inp.chapter.title.slice(0, 200), note: inp.chapter.note?.slice(0, 2000), at: at.slice(0, 10) }) }
  const parts = [was !== old.status ? `${was} → ${old.status}` : '', inp.chapter?.title ? `chapter: ${inp.chapter.title}` : '', clean.progress !== undefined ? `progress ${old.progress}${old.total ? '/' + old.total : ''}` : ''].filter(Boolean)
  l.log.push({ id: uid(), at, kind: 'record', text: `${info.name}: ${old.title}${parts.length ? ' · ' + parts.join(' · ') : ' updated'}${from ? ` from ${from}` : ''}`, confidant: info.conf })
  if (!isDone(old.kind, was) && isDone(old.kind, old.status) && from.startsWith('journal')) bump(l, info.stat, 1)
}

/** Save a record from the app. Marking it done earns +1 to its stat. */
export function saveRecord(r: Partial<Rec> & { kind: RecKind; title: string }) {
  const info = kindInfo(r.kind)
  const old = r.id ? life.records?.find(x => x.id === r.id) : undefined
  const finishing = isDone(r.kind, r.status ?? '') && !(old && isDone(old.kind, old.status))
  const text = old ? `${info.name}: ${r.title}${old.status !== r.status ? ` · ${old.status} → ${r.status}` : ' updated'}` : `${info.name}: added ${r.title} (${r.status})`
  change('record', text + (finishing ? ` · ${STATS.find(s => s.id === info.stat)?.name} +1` : ''), l => {
    l.records ??= []
    const t = old && l.records.find(x => x.id === old.id)
    if (t) Object.assign(t, r, { updatedAt: Date.now() })
    else l.records.push({ chapters: [], ...r, id: r.id ?? uid(), status: r.status ?? info.statuses[0], updatedAt: Date.now() } as Rec)
    if (finishing) bump(l, info.stat, 1)
  }, { confidant: info.conf, stat: finishing ? info.stat : undefined })
}

export function removeRecord(id: string) {
  const r = life.records?.find(x => x.id === id)
  if (r) change('record', `${kindInfo(r.kind).name}: removed ${r.title}`, l => { l.records = (l.records ?? []).filter(x => x.id !== id) }, { note: 'removed:' + id })
}

/** A chapter or session note on a record, like a book chapter you just read. */
export function addChapter(id: string, title: string, note: string, progress?: number) {
  const r = life.records?.find(x => x.id === id)
  if (!r) return
  const info = kindInfo(r.kind)
  change('record', `${r.title}: ${title}${progress !== undefined ? ` · now at ${progress}${r.total ? '/' + r.total : ''} ${info.unit ?? ''}`.trimEnd() : ''}`, l => {
    const t = l.records!.find(x => x.id === id)!
    t.chapters = [...(t.chapters ?? []), { id: uid(), title: title.slice(0, 200), note: note.slice(0, 2000) || undefined, at: today() }]
    if (progress !== undefined) t.progress = progress
    t.updatedAt = Date.now()
  }, { confidant: info.conf, note: note.slice(0, 1000) || undefined })
}

export function removeChapter(id: string, chId: string) {
  const r = life.records?.find(x => x.id === id)
  const c = r?.chapters?.find(x => x.id === chId)
  if (r && c) change('record', `${r.title}: removed note ${c.title}`, l => { const t = l.records!.find(x => x.id === id)!; t.chapters = (t.chapters ?? []).filter(x => x.id !== chId); t.updatedAt = Date.now() })
}

/** Bring in many records at once (Bookmory export, interview sheet, starter file). Your own reviews and chapter notes are kept. */
export function importRecords(recs: (Partial<Rec> & { kind: RecKind; title: string })[], source: string, extra: { story?: Objective[]; agenda?: (Omit<AgendaItem, 'id'> & { id?: string })[]; gym?: GymPlan; routines?: (Routine & { replaces?: string[] })[]; patches?: { id: string; mins?: number; time?: string; prio?: Routine['prio']; days?: number[]; target?: number }[]; cast?: Cast[]; storyFocus?: string } = {}) {
  let added = 0, updated = 0
  const todo = { added: 0, updated: 0, merged: 0, patched: 0 }
  const cast = { added: 0, updated: 0 }
  change('record', `Imported from ${source}`, l => {
    l.records ??= []
    for (const inp of recs) {
      const old = findRec(l.records, inp)
      if (old) {
        for (const [k, v] of Object.entries(inp)) if (v !== undefined && v !== '' && !(k === 'review' && old.review) && !(k === 'id') && !(k === 'chapters') && !(k === 'fixes') && !(k === 'queue')) (old as unknown as Record<string, unknown>)[k] = v
        if (inp.queue?.length) { old.queue ??= []; for (const q of inp.queue) if (!old.queue.some(x => x.id === q.id)) old.queue.push({ ...q }) }
        if (inp.fixes?.length) { old.fixes ??= []; for (const f of inp.fixes) if (!old.fixes.some(x => x.id === f.id)) old.fixes.push({ ...f }) }
        if (inp.kind === 'writing' && inp.chapters?.length) {
          old.chapters ??= []
          for (const c of inp.chapters) { const m = old.chapters.find(x => x.title === c.title); if (m) Object.assign(m, { text: c.text ?? m.text, status: c.status ?? m.status, lang: c.lang ?? m.lang, done: m.done ?? c.done }); else old.chapters.push({ ...c, id: c.id ?? uid(), at: c.at || today() }) }
          old.progress = old.chapters.length
        }
        old.updatedAt = Date.now(); updated++
      } else {
        const chapters = (inp.chapters ?? []).map(c => ({ ...c, id: c.id ?? uid(), at: c.at || today() }))
        l.records.push({ status: kindInfo(inp.kind).statuses[0], ...inp, chapters, ...(inp.kind === 'writing' && chapters.length ? { progress: chapters.length } : {}), id: inp.id ?? uid(), updatedAt: Date.now() } as Rec); added++
      }
    }
    for (const o of extra.story ?? []) { const i = l.story.findIndex(x => x.id === o.id); if (i >= 0) l.story[i] = { ...l.story[i], ...o, done: l.story[i].done || o.done }; else { const b = l.story.findIndex(x => x.boss); b >= 0 && !o.boss ? l.story.splice(b, 0, o) : l.story.push(o) } }
    for (const a of extra.agenda ?? []) if (!l.agenda.some(x => x.date === a.date && x.title === a.title)) l.agenda.push({ ...a, id: a.id ?? uid() })
    if (extra.gym?.days.length) l.gym = { ...extra.gym, updatedAt: Date.now() }
    if (extra.storyFocus && l.records.some(r => r.id === extra.storyFocus)) l.storyFocus = extra.storyFocus
    for (const c of extra.cast ?? []) {
      l.cast ??= []
      const o = l.cast.find(x => x.id === c.id)
      if (o) { Object.assign(o, { ...c, scenes: [...o.scenes, ...c.scenes.filter(sc => !o.scenes.some(x => x.at === sc.at && x.note === sc.note))], updatedAt: Date.now() }); cast.updated++ }
      else { l.cast.push({ ...c, updatedAt: Date.now() }); cast.added++ }
    }
    l.routines ??= []
    for (const p of extra.patches ?? []) {
      const o = l.routines.find(x => x.id === p.id)
      if (!o) continue
      if (p.mins !== undefined) o.mins = p.mins
      if (p.time !== undefined) o.time = p.time
      if (p.prio !== undefined) o.prio = p.prio
      if (p.days !== undefined) o.days = p.days
      if (p.target !== undefined && o.per !== 'once') o.target = p.target
      o.updatedAt = Date.now(); todo.patched++
    }
    for (const { replaces, ...r } of extra.routines ?? []) {
      // a to-do that replaces others takes over their ticks, and the old ones go
      const gone = (replaces ?? []).filter(id => id !== r.id).map(id => l.routines!.find(x => x.id === id)).filter((x): x is Routine => !!x)
      const ticks = gone.flatMap(x => x.done), skips = gone.flatMap(x => x.skipped ?? [])
      if (gone.length) { l.routines = l.routines!.filter(x => !gone.includes(x)); todo.merged += gone.length }
      const o = l.routines!.find(x => x.id === r.id)
      if (o) { Object.assign(o, { ...r, done: [...new Set([...o.done, ...r.done, ...ticks])].sort(), skipped: o.skipped || skips.length ? [...new Set([...(o.skipped ?? []), ...skips])] : undefined, updatedAt: Date.now() }); todo.updated++ }
      else { l.routines!.push({ ...r, done: [...new Set([...r.done, ...ticks])].sort(), ...(skips.length ? { skipped: [...new Set(skips)] } : {}), updatedAt: Date.now() }); todo.added++ }
    }
  })
  const last = life.log[life.log.length - 1]
  last.text = `Imported from ${source}: ${added} added, ${updated} updated` + (extra.story?.length ? `, ${extra.story.length} objectives` : '') + (extra.agenda?.length ? `, ${extra.agenda.length} calendar items` : '') + (extra.gym?.days.length ? `, gym plan of ${extra.gym.days.length} days` : '') + (extra.routines?.length || extra.patches?.length ? `, to-dos: ${todo.added} added, ${todo.updated + todo.patched} updated${todo.merged ? `, ${todo.merged} merged in` : ''}` : '') + (extra.cast?.length ? `, story cast: ${cast.added} added, ${cast.updated} updated` : '')
  persist(); emit()
  return { added, updated, todo, cast }
}

/** The story you are working on: the one you picked, else the first novel with scenes left. */
export const focusStory = (l: Life): RecT | undefined => {
  const ws = (l.records ?? []).filter(r => r.kind === 'writing' && r.queue?.length)
  return ws.find(r => r.id === l.storyFocus) ?? ws.find(r => !r.short && r.queue!.some(q => !q.done))
}
/** The next scene of the story you are working on, with how far along its to-do is. */
export function nextScene(l: Life) {
  const rec = focusStory(l)
  const q = rec?.queue ?? []
  const item = q.find(x => !x.done)
  return rec && item ? { rec, item, n: q.filter(x => x.done).length, of: q.length } : undefined
}
const isWriting = (r: Routine) => r.conf === 'write' && r.per !== 'once'
export function setStoryFocus(id: string) {
  const r = life.records?.find(x => x.id === id)
  if (!r) return
  change('record', `Story to-do: now working on ${r.title}`, l => { l.storyFocus = id }, { confidant: 'write' })
}
export function queueTick(recId: string, itemId: string, on: boolean) {
  const r = life.records?.find(x => x.id === recId); const q = r?.queue?.find(x => x.id === itemId)
  if (!r || !q) return
  change('record', `${r.title}: ${on ? 'done' : 'not done'}: ${q.title}`, l => { const t = l.records!.find(x => x.id === recId)!.queue!.find(x => x.id === itemId)!; t.done = on ? today() : undefined }, { confidant: 'write', stat: on ? 'charm' : undefined })
}
export function queueAdd(recId: string, title: string) {
  const r = life.records?.find(x => x.id === recId)
  if (!r || !title.trim()) return
  change('record', `${r.title}: added to the story to-do: ${title.trim().slice(0, 200)}`, l => { const t = l.records!.find(x => x.id === recId)!; (t.queue ??= []).push({ id: 'q-' + uid(), title: title.trim().slice(0, 200) }) }, { confidant: 'write' })
}
export function queueRemove(recId: string, itemId: string) {
  const r = life.records?.find(x => x.id === recId); const q = r?.queue?.find(x => x.id === itemId)
  if (!r || !q) return
  change('record', `${r.title}: removed from the story to-do: ${q.title}`, l => { const t = l.records!.find(x => x.id === recId)!; t.queue = t.queue!.filter(x => x.id !== itemId) }, { confidant: 'write' })
}

/** The story a cast member belongs to, by record id or title. */
export const castStory = (l: Life, c: Cast) => (l.records ?? []).find(r => r.kind === 'writing' && (r.id === c.story || r.title === c.story))
/** A character's rank 1 to 10: one step for every two points, a point being a played scene or a chapter they appear in. */
export function castRank(l: Life, c: Cast) {
  const keys = [c.name, c.alt].filter((x): x is string => !!x && x.length > 1).map(x => x.toLowerCase())
  const chapters = (castStory(l, c)?.chapters ?? []).filter(ch => keys.some(k => `${ch.title}\n${ch.text ?? ''}`.toLowerCase().includes(k))).length
  const pts = chapters + c.scenes.length
  return { chapters, scenes: c.scenes.length, pts, rank: Math.min(10, 1 + Math.floor(pts / 2)), next: pts % 2 ? 1 : 2 }
}
/** Log a scene you played with a character; it counts toward their rank. */
export function playScene(id: string, note = '') {
  const c = life.cast?.find(x => x.id === id)
  if (!c) return
  const r0 = castRank(life, c).rank
  const r1 = castRank(life, { ...c, scenes: [...c.scenes, { at: today() }] }).rank
  change('confidant', `${c.name}: played a scene${note.trim() ? `: ${note.trim().slice(0, 200)}` : ''}${r1 > r0 ? ` · rank ${r0} → ${r1}` : ''}`, l => {
    const t = l.cast!.find(x => x.id === id)!
    t.scenes.push({ at: today(), ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}) }); t.updatedAt = Date.now()
  }, { confidant: 'write' })
}
/** Add or change a character (name, story, role, arc and who their romance arc is with, inside the story). */
export function saveCast(c: Omit<Cast, 'scenes' | 'id'> & { id?: string }) {
  const id = c.id ?? uid()
  const old = life.cast?.find(x => x.id === id)
  change('confidant', old ? `Story cast: ${c.name} updated` : `Story cast: ${c.name} added`, l => {
    l.cast ??= []
    const t = l.cast.find(x => x.id === id)
    if (t) Object.assign(t, c, { id, scenes: t.scenes, updatedAt: Date.now() }); else l.cast.push({ ...c, id, scenes: [], updatedAt: Date.now() })
  }, { confidant: 'write' })
}
export function removeCast(id: string) {
  const c = life.cast?.find(x => x.id === id)
  if (!c) return
  change('confidant', `Story cast: ${c.name} removed`, l => { l.cast = l.cast!.filter(x => x.id !== id); for (const x of l.cast) if (x.pair === id) x.pair = undefined }, { confidant: 'write' })
}

/** Add or replace chapters of a story with their full text (from files or the editor). */
export function putChapters(id: string, chs: { title: string; text: string; status?: string }[]) {
  const r = life.records?.find(x => x.id === id)
  if (!r || !chs.length) return
  change('record', `${r.title}: ${chs.length === 1 ? `chapter ${chs[0].title} saved` : `${chs.length} chapters saved`}`, l => {
    const t = l.records!.find(x => x.id === id)!
    t.chapters ??= []
    for (const c of chs) { const m = t.chapters.find(x => x.title === c.title); if (m) { m.text = c.text; if (c.status) m.status = c.status } else t.chapters.push({ id: uid(), title: c.title.slice(0, 200), text: c.text, status: c.status, at: today() }) }
    if (t.kind === 'writing') t.progress = t.chapters.length
    t.updatedAt = Date.now()
  }, { confidant: kindInfo(r.kind).conf })
}

/** Change one chapter of a story in place: mark it done, set its language or status. */
export function patchChapter(id: string, chId: string, patch: Partial<Pick<Chapter, 'done' | 'lang' | 'status'>>, text: string) {
  const r = life.records?.find(x => x.id === id)
  if (!r) return
  change('record', `${r.title}: ${text}`, l => {
    const c = l.records!.find(x => x.id === id)!.chapters?.find(x => x.id === chId)
    if (c) Object.assign(c, patch)
    l.records!.find(x => x.id === id)!.updatedAt = Date.now()
  }, { confidant: 'write' })
}

/** Save what you wrote while playing a scene in the story chat. */
export function addPlay(id: string, chId: string, text: string) {
  const r = life.records?.find(x => x.id === id)
  const ch = r?.chapters?.find(x => x.id === chId)
  if (!r || !ch || !text.trim()) return
  change('record', `${r.title}: roleplay saved on ${ch.title}`, l => {
    const t = l.records!.find(x => x.id === id)!
    const c = t.chapters!.find(x => x.id === chId)!
    c.plays = [...(c.plays ?? []), { at: new Date().toISOString(), text: text.trim() }]
    t.updatedAt = Date.now()
  }, { confidant: 'write' })
}

/** The to-improve list of a story: add an item, tick it, or take it off. */
export function editFix(id: string, op: { add: { text: string; ch?: string } } | { toggle: string } | { remove: string }) {
  const r = life.records?.find(x => x.id === id)
  if (!r) return
  const f = 'toggle' in op ? r.fixes?.find(x => x.id === op.toggle) : 'remove' in op ? r.fixes?.find(x => x.id === op.remove) : undefined
  const text = 'add' in op ? `to improve: ${op.add.text.slice(0, 60)}` : 'toggle' in op ? `${f?.done ? 'reopened' : 'fixed'}: ${f?.text.slice(0, 60)}` : `removed from to improve: ${f?.text.slice(0, 60)}`
  change('record', `${r.title}: ${text}`, l => {
    const t = l.records!.find(x => x.id === id)!
    t.fixes ??= []
    if ('add' in op) t.fixes.push({ id: uid(), text: op.add.text.trim(), ch: op.add.ch || undefined, done: false })
    else if ('toggle' in op) { const x = t.fixes.find(y => y.id === op.toggle); if (x) x.done = !x.done }
    else t.fixes = t.fixes.filter(y => y.id !== op.remove)
    t.updatedAt = Date.now()
  }, { confidant: 'write' })
}

/** Replace the gym plan (from a starter file or the plan editor). */
export function setGymPlan(plan: GymPlan) {
  change('confidant', `Gym plan saved: ${plan.days.map(d => d.focus).join(', ')}`, l => { l.gym = { ...plan, updatedAt: Date.now() } }, { confidant: 'gym' })
}

export interface SetLog { name: string; done: boolean; weight?: string; note?: string; sets?: number; reps?: string }
/** Log one gym session against a plan day. Each exercise becomes a line on the session, and the session earns Guts +1. */
export function logWorkout(day: GymDay, date: string, sets: SetLog[], note: string) {
  const did = sets.filter(x => x.done)
  const title = `${day.name} · ${day.focus}`
  const id = 'wo-' + date + '-' + day.id
  const old = life.records?.find(x => x.id === id)
  change('record', `Gym: ${title} on ${date}, ${did.length} of ${sets.length} exercises${old ? ' (updated)' : ' · Guts +1'}`, l => {
    l.records ??= []
    const chapters = sets.map((x, i) => ({ id: `${id}-${i}`, title: x.name, at: date, status: x.done ? 'done' : 'skipped', note: [x.sets ? `${x.sets}x${x.reps ?? ''}` : x.reps ?? '', x.weight ? `${x.weight}` : '', x.note ?? ''].filter(Boolean).join(' · ') || undefined }))
    const rec: Rec = { id, kind: 'workout', title, sub: day.name, status: did.length ? 'done' : 'skipped', date, notes: note.slice(0, 2000) || undefined, progress: did.length, total: sets.length, chapters, updatedAt: Date.now() }
    const i = l.records.findIndex(x => x.id === id)
    if (i >= 0) l.records[i] = rec; else { l.records.push(rec); if (did.length) bump(l, 'guts', 1) }
  }, { confidant: 'gym', stat: old || !did.length ? undefined : 'guts', note: note.slice(0, 1000) || undefined })
}

// ---------- To-do ----------

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** First day of the day, week (Monday) or month that a date falls in, and the day after it ends. */
export function period(per: Per, date: string) {
  if (per === 'once') return { from: '0000-01-01', to: '9999-12-31' }
  const d = new Date(date + 'T00:00:00')
  if (per === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  if (per === 'month') d.setDate(1)
  const e = new Date(d)
  if (per === 'day') e.setDate(e.getDate() + 1); else if (per === 'week') e.setDate(e.getDate() + 7); else e.setMonth(e.getMonth() + 1)
  return { from: ymd(d), to: ymd(e) }
}
/** Days a to-do was done: your ticks, plus any linked tracker records (like gym sessions) done that day. */
export function routineDays(l: Life, r: Routine) {
  const days = new Set(r.done)
  if (r.auto) for (const x of l.records ?? []) if (x.kind === r.auto && x.date && kindInfo(x.kind).done.includes(x.status)) days.add(x.date)
  return days
}
/** The day after a date. */
export function nextDay(date: string) { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + 1); return ymd(d) }
/** Skip a recurring to-do for a day (no penalty; gym's workout moves to the next day), or undo the skip. */
export function skipRoutine(id: string, date: string, on: boolean) {
  const r = life.routines?.find(x => x.id === id)
  if (!r || r.per === 'once' || Boolean(r.skipped?.includes(date)) === on) return
  change('confidant', on ? `To-do skipped: ${r.title} on ${date}${r.auto === 'workout' ? ', workout moves to tomorrow' : ''}` : `To-do skip undone: ${r.title} on ${date}`, l => {
    const t = l.routines!.find(x => x.id === id)!
    t.skipped = on ? [...new Set([...(t.skipped ?? []), date])].sort() : (t.skipped ?? []).filter(d => d !== date)
    t.updatedAt = Date.now()
  }, { confidant: r.conf })
}
/** Move a one-time to-do to another day (tomorrow unless a date is given). */
export function postponeRoutine(id: string, to = nextDay(today())) {
  const r = life.routines?.find(x => x.id === id)
  if (!r || r.per !== 'once') return
  change('confidant', `To-do moved: ${r.title} to ${to}`, l => { const t = l.routines!.find(x => x.id === id)!; t.due = to; t.updatedAt = Date.now() }, { confidant: r.conf })
}

/** The next gym day in your split: the one after your last logged session. Skipping a day leaves it next. */
export function gymNextIndex(l: Life) {
  const days = l.gym?.days ?? []
  const last = (l.records ?? []).filter(r => r.kind === 'workout' && r.status === 'done').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0]
  return last ? (days.findIndex(d => `${d.name} · ${d.focus}` === last.title) + 1) % Math.max(days.length, 1) : 0
}
/** Which gym day falls on each date from today, when gym is a daily to-do: done today, skipped today, or the split in order. */
export function gymAhead(l: Life, dates: string[]) {
  const days = l.gym?.days ?? []
  const rt = (l.routines ?? []).find(r => r.auto === 'workout')
  const out = new Map<string, { title: string; note?: string }>()
  if (!days.length || rt?.per !== 'day') return out
  const t = today()
  const doneToday = (l.records ?? []).find(r => r.kind === 'workout' && r.status === 'done' && r.date === t)
  let i = gymNextIndex(l)
  for (const d of dates.filter(x => x >= t).sort()) {
    if (d === t && doneToday) { out.set(d, { title: doneToday.title, note: 'done' }); continue }
    if (rt.skipped?.includes(d)) { out.set(d, { title: `${days[i].name} · ${days[i].focus}`, note: 'skipped, moves to the next day' }); continue }
    out.set(d, { title: `${days[i].name} · ${days[i].focus}` }); i = (i + 1) % days.length
  }
  return out
}

// ---------- Wake-up and bedtime ----------

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
/** The date a bedtime belongs to: before 5 AM counts as the evening before. */
export function bedDate(d = new Date()) { const x = new Date(d); if (x.getHours() < 5) x.setDate(x.getDate() - 1); return ymd(x) }
/** Record a wake-up or bedtime: now, or a given HH:MM for a given date. */
export function logSleep(which: 'wake' | 'bed', at?: { date: string; time: string }) {
  const now = new Date()
  const date = at?.date ?? (which === 'bed' ? bedDate(now) : ymd(now))
  const time = at?.time ?? hm(now)
  if (!/^\d\d:\d\d$/.test(time)) return
  change('log', `${which === 'wake' ? 'Woke up' : 'Went to bed'} at ${time} on ${date}`, l => {
    l.sleep ??= {}
    l.sleep[date] = { ...l.sleep[date], [which]: time, updatedAt: Date.now() }
  }, { confidant: 'self' })
}
/** Hours and minutes slept between one evening's bedtime and the next morning's wake-up. */
export function sleptMinutes(l: Life, wakeDate: string) {
  const prev = new Date(wakeDate + 'T00:00:00'); prev.setDate(prev.getDate() - 1)
  const bed = l.sleep?.[ymd(prev)]?.bed, wake = l.sleep?.[wakeDate]?.wake
  if (!bed || !wake) return null
  const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3)
  const b = toMin(bed), w = toMin(wake)
  const m = b >= 12 * 60 ? 24 * 60 - b + w : w - b
  return m > 0 && m < 20 * 60 ? m : null
}

export function routineCount(l: Life, r: Routine, date = today()) {
  const { from, to } = period(r.per, date)
  return [...routineDays(l, r)].filter(d => d >= from && d < to).length
}
function findRoutine(l: Life, key: string) {
  const k = key.trim().toLowerCase()
  return (l.routines ?? []).find(r => r.id === key) ?? (l.routines ?? []).find(r => r.title.toLowerCase() === k) ?? (l.routines ?? []).find(r => r.title.toLowerCase().includes(k) || k.includes(r.title.toLowerCase()))
}
function tickInto(l: Life, r: Routine, date: string, on: boolean, from = '') {
  const before = routineCount(l, r, date)
  r.done = on ? [...new Set([...r.done, date])].sort() : r.done.filter(d => d !== date)
  r.updatedAt = Date.now()
  const after = routineCount(l, r, date)
  const span = r.per === 'day' ? 'today' : r.per === 'week' ? 'this week' : 'this month'
  let text = `To-do: ${r.title} ${on ? 'done' : 'unticked'} on ${date}` + (r.per === 'once' ? '' : ` · ${after}/${r.target} ${span}`)
  if (before < r.target && after >= r.target) { bump(l, r.stat, 1); text += ` · target met, ${statName(r.stat)} +1` }
  else if (before >= r.target && after < r.target) { bump(l, r.stat, -1); text += ` · ${statName(r.stat)} -1` }
  l.log.push({ id: uid(), at: new Date().toISOString(), kind: 'confidant', text: text + (from ? ` from ${from}` : ''), confidant: r.conf, stat: before < r.target && after >= r.target ? r.stat : undefined })
}
/** Tick or untick a to-do for a day. */
export function tickRoutine(id: string, date: string, on: boolean) {
  const r = life.routines?.find(x => x.id === id)
  if (!r || (on && r.done.includes(date)) || (!on && !r.done.includes(date))) return
  undoStack.push(JSON.stringify(life)); if (undoStack.length > 30) undoStack.shift()
  const next = structuredClone(life)
  tickInto(next, next.routines!.find(x => x.id === id)!, date, on)
  if (isWriting(r)) {
    // a story-writing session moves the story to-do on: ticking marks its next scene done, unticking takes that back
    const rec = focusStory(next)
    if (rec) {
      if (on) { const q = rec.queue!.find(x => !x.done); if (q) { q.done = date; next.log.push({ id: uid(), at: new Date().toISOString(), kind: 'record', text: `${rec.title}: done: ${q.title}`, confidant: 'write' }) } }
      else { const q = [...rec.queue!].reverse().find(x => x.done === date); if (q) q.done = undefined }
    }
  }
  next.updatedAt = Date.now(); life = next
  persist(); emit(); changeListeners.forEach(f => f())
}
export function saveRoutine(r: Omit<Routine, 'id' | 'done' | 'updatedAt'> & { id?: string }) {
  const old = r.id ? life.routines?.find(x => x.id === r.id) : undefined
  const how = r.per === 'once' ? 'one-time' + (r.due ? `, due ${r.due}` : '') : `${r.target} a ${r.per}`
  change('confidant', old ? `To-do changed: ${r.title}, ${how}` : `To-do added: ${r.title}, ${how}`, l => {
    l.routines ??= []
    const t = old && l.routines.find(x => x.id === old.id)
    if (t) Object.assign(t, r, { updatedAt: Date.now() })
    else l.routines.push({ ...r, id: r.id ?? 'rt-' + uid(), done: [], updatedAt: Date.now() })
  }, { confidant: r.conf })
}
export function removeRoutine(id: string) {
  const r = life.routines?.find(x => x.id === id)
  if (r) change('confidant', `To-do removed: ${r.title}`, l => { l.routines = (l.routines ?? []).filter(x => x.id !== id) }, { confidant: r.conf, note: 'todo-removed:' + id })
}
