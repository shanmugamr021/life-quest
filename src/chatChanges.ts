// The chat's suggested changes: what Claude may propose, how each is checked, shown and applied.
// Nothing here saves by itself; a change runs only when you press Apply on its card.
import { CONFIDANTS, KINDS, MOVED_KINDS, plannedOn, STATS, WEEKDAYS, weekday, type Life, type RecKind, type StatId } from './data'
import { addAgenda, gymNextIndex, logActivity, logSleep, routineDays, saveRecord, skipRoutine, tickRoutine, today, toggleObjective } from './store'

export type Change =
  | { type: 'tick'; id: string; date: string; done: boolean }
  | { type: 'skip'; id: string; date: string }
  | { type: 'log'; text: string; stat: StatId; area?: string; minutes?: number; note?: string }
  | { type: 'record'; id?: string; kind: RecKind; title: string; sub?: string; status: string; date?: string; notes?: string }
  | { type: 'objective'; id: string; done: boolean }
  | { type: 'sleep'; which: 'wake' | 'bed'; date: string; time: string }
  | { type: 'agenda'; date: string; time: string; title: string }

const KIND_IDS = KINDS.map(k => k.id).filter(k => k !== 'workout' && !MOVED_KINDS.includes(k))
const low = (s: unknown) => typeof s === 'string' ? s.trim().toLowerCase() : ''
const near = (a: string, b: string) => !!a && !!b && (a.includes(b) || b.includes(a))
/** A to-do by its id, or by words from its title (from a chat that can't see your ids); today's planned ones first. */
function findTodo(life: Life, c: Record<string, unknown>) {
  const rts = life.routines ?? []
  const byId = typeof c.id === 'string' ? rts.find(r => r.id === c.id) : undefined
  if (byId) return byId
  const q = low(c.todo ?? c.title)
  if (!q) return undefined
  const t = today()
  const hits = rts.filter(r => near(r.title.toLowerCase(), q) || (q.includes('gym') && r.auto === 'workout'))
  return hits.find(r => plannedOn(r, t)) ?? hits[0]
}
/** A tracker record by its id, or by words from its title (an interview's company, a game's name); open ones first. */
function findRecord(life: Life, c: Record<string, unknown>) {
  const recs = (life.records ?? []).filter(r => !MOVED_KINDS.includes(r.kind))
  const byId = typeof c.id === 'string' ? recs.find(r => r.id === c.id) : undefined
  if (byId) return byId
  const q = low(c.match)
  if (!q) return undefined
  const hits = recs.filter(r => (!c.kind || r.kind === c.kind) && near(r.title.toLowerCase(), q))
  return hits.find(r => KINDS.find(k => k.id === r.kind)?.active.includes(r.status)) ?? hits[0]
}
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s)
const str = (v: unknown, n: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined

/** Keeps only well-formed changes that point at things you have; anything else is dropped. */
export function cleanChanges(life: Life, raw: unknown): Change[] {
  const out: Change[] = []
  const t = today()
  for (const c of (Array.isArray(raw) ? raw : []).slice(0, 8) as Record<string, unknown>[]) {
    if (!c || typeof c !== 'object') continue
    const date = isDate(c.date) && c.date <= t ? c.date : t
    const rt = c.type === 'tick' || c.type === 'skip' ? findTodo(life, c) : undefined
    if (c.type === 'tick' && rt) out.push({ type: 'tick', id: rt.id, date, done: c.done !== false })
    else if (c.type === 'skip' && rt && rt.per !== 'once') out.push({ type: 'skip', id: rt.id, date })
    else if (c.type === 'log' && str(c.text, 300) && STATS.some(s => s.id === c.stat))
      out.push({ type: 'log', text: str(c.text, 300)!, stat: c.stat as StatId, area: CONFIDANTS.some(x => x.id === c.area) ? c.area as string : undefined, minutes: Number(c.minutes) > 0 && Number(c.minutes) < 1440 ? Math.round(Number(c.minutes)) : undefined, note: str(c.note, 500) })
    else if (c.type === 'record') {
      const old = findRecord(life, c)
      const kind = (old?.kind ?? c.kind) as RecKind
      if (!KIND_IDS.includes(kind)) continue
      const info = KINDS.find(k => k.id === kind)!
      const status = typeof c.status === 'string' && info.statuses.includes(c.status) ? c.status : old?.status
      const title = old ? old.title : str(c.title, 200)
      if (!status || !title) continue
      out.push({ type: 'record', id: old?.id, kind, title, sub: str(c.sub, 200) ?? old?.sub, status, date: isDate(c.date) ? c.date : old?.date, notes: str(c.notes, 1000) })
    }
    else if (c.type === 'objective') {
      const o = life.story.find(x => x.id === c.id) ?? (low(c.title) ? life.story.find(x => near(x.title.toLowerCase(), low(c.title))) : undefined)
      if (o) out.push({ type: 'objective', id: o.id, done: c.done !== false })
    }
    else if (c.type === 'sleep' && (c.which === 'wake' || c.which === 'bed') && typeof c.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)) out.push({ type: 'sleep', which: c.which, date, time: c.time })
    else if (c.type === 'agenda' && isDate(c.date) && str(c.title, 200)) out.push({ type: 'agenda', date: c.date, time: str(c.time, 20) ?? 'Any time', title: str(c.title, 200)! })
  }
  return out
}

const dayName = (d: string) => d === today() ? 'today' : `${WEEKDAYS[weekday(d)]} ${d.slice(8)}`

/** One line in plain words for the change card. */
export function describe(life: Life, c: Change): string {
  const rt = 'id' in c && c.id ? (life.routines ?? []).find(r => r.id === c.id) : undefined
  switch (c.type) {
    case 'tick': return `${c.done ? 'Tick' : 'Untick'} "${rt?.title}" for ${dayName(c.date)}`
    case 'skip': return `Skip "${rt?.title}" ${dayName(c.date)}${rt?.auto === 'workout' ? ' (the workout moves to tomorrow)' : ''}`
    case 'log': return `Log "${c.text}"${c.minutes ? `, ${c.minutes} min` : ''} · ${STATS.find(s => s.id === c.stat)?.name} +1${c.area ? ` · ${CONFIDANTS.find(x => x.id === c.area)?.name}` : ''}`
    case 'record': {
      const old = c.id ? life.records?.find(r => r.id === c.id) : undefined
      const name = KINDS.find(k => k.id === c.kind)?.name
      return old ? `${name}: ${old.title}${old.status !== c.status ? `, ${old.status} → ${c.status}` : ''}${c.date && c.date !== old.date ? `, date ${c.date}` : ''}${c.notes ? `, note: ${c.notes}` : ''}`
        : `${name}: add "${c.title}"${c.sub ? ` (${c.sub})` : ''}, ${c.status}${c.date ? `, ${c.date}` : ''}`
    }
    case 'objective': return `Main story: ${c.done ? 'clear' : 'reopen'} "${life.story.find(o => o.id === c.id)?.title}"`
    case 'sleep': return `${c.which === 'wake' ? 'Woke up' : 'Went to bed'} at ${c.time}, ${dayName(c.date)}`
    case 'agenda': return `Calendar: ${c.title}, ${c.date} ${c.time}`
  }
}

/** Runs one change through the same functions the app's own buttons use, so it lands in History and can be undone. */
export function applyChange(life: Life, c: Change) {
  switch (c.type) {
    case 'tick': tickRoutine(c.id, c.date, c.done); break
    case 'skip': skipRoutine(c.id, c.date, true); break
    case 'log': logActivity({ text: c.text, stat: c.stat, confidant: c.area, minutes: c.minutes, note: c.note }); break
    case 'record': {
      const old = c.id ? life.records?.find(r => r.id === c.id) : undefined
      const notes = c.notes ? [old?.notes, `${today()}: ${c.notes}`].filter(Boolean).join('\n') : old?.notes
      saveRecord({ ...(old ?? {}), id: old?.id, kind: c.kind, title: c.title, sub: c.sub, status: c.status, date: c.date, notes })
      break
    }
    case 'objective': toggleObjective(c.id, c.done); break
    case 'sleep': logSleep(c.which, { date: c.date, time: c.time }); break
    case 'agenda': addAgenda({ date: c.date, time: c.time, title: c.title }); break
  }
}

/** What Claude sees of your Life Quest: today's to-dos, open interviews and trackers, the main story. */
export function buildContext(life: Life) {
  const t = today()
  const now = new Date()
  const rts = (life.routines ?? []).map(r => {
    const done = routineDays(life, r)
    return { id: r.id, title: r.title, per: r.per, time: r.time, planned_today: plannedOn(r, t), done_today: done.has(t), skipped_today: !!r.skipped?.includes(t), ...(r.per === 'once' ? { due: r.due, done: done.size > 0 } : {}), ...(r.auto === 'workout' ? { gym: true } : {}) }
  }).filter(r => r.per !== 'once' || !r.done)
  const recs = (life.records ?? []).filter(r => !MOVED_KINDS.includes(r.kind) && r.kind !== 'workout')
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  const interviews = recs.filter(r => r.kind === 'interview').slice(0, 25).map(r => ({ id: r.id, company: r.title, role: r.sub, status: r.status, date: r.date }))
  const other = recs.filter(r => r.kind !== 'interview').slice(0, 30).map(r => ({ id: r.id, kind: r.kind, title: r.title, status: r.status }))
  const gymDay = life.gym?.days[gymNextIndex(life)]
  const ctx = {
    now: `${t} ${WEEKDAYS[weekday(t)]} ${now.toTimeString().slice(0, 5)}`,
    todos: rts, interviews, other_trackers: other,
    main_story: life.story.map(o => ({ id: o.id, title: o.title, done: o.done })),
    next_gym_day: gymDay ? `${gymDay.name} · ${gymDay.focus}` : undefined,
    stats: STATS.map(s => s.id), areas: CONFIDANTS.map(c => ({ id: c.id, name: c.name })),
    tracker_statuses: Object.fromEntries(KINDS.filter(k => KIND_IDS.includes(k.id)).map(k => [k.id, k.statuses])),
  }
  return ctx
}

export function buildPrompt(life: Life, history: { who: 'me' | 'claude'; text: string }[], message: string) {
  const t = today()
  const ctx = buildContext(life)
  const turns = history.slice(-8).map(h => `${h.who === 'me' ? 'Shan' : 'You'}: ${h.text}`).join('\n')
  return `You are the chat inside Life Quest, Shan's Persona-style life tracker. Shan types plain updates about his day. Turn them into changes to his tracker and answer briefly.

Tone: a warm, witty friend. Mostly English with an occasional Tamil word where it fits (dai, seri, super). One to three short sentences. Never romantic. Cheer real effort; no lectures.

Rules:
- Suggest only changes his words support. Never invent things he didn't say. If something is unclear (which interview, which day), ask one short question and suggest no change for it.
- Use only ids that appear in the data below. Dates are YYYY-MM-DD; "today" is ${t}. Never a future date for something already done.
- A to-do he did: {"type":"tick","id":…}. A to-do he skipped: {"type":"skip","id":…} (skipping the gym to-do moves that workout to tomorrow).
- Anything he did that is worth logging (a cardio session, a walk, a talk with a friend): {"type":"log","text":"…","stat":<a stat id>,"area":<an area id>,"minutes":n}. Log a partial workout this way too, alongside skipping the full one.
- A tracker change: {"type":"record","id":<existing id>,"status":<one of that kind's statuses>,"date":…,"notes":"…"}; a new tracker entry: {"type":"record","kind":…,"title":…,"sub":…,"status":…,"date":…}. A finished interview with no result yet is "attended" (or "awaiting result" if he says he is waiting).
- A main story step cleared: {"type":"objective","id":…,"done":true}. Wake-up or bedtime: {"type":"sleep","which":"wake"|"bed","time":"HH:MM"}. Something coming up: {"type":"agenda","date":…,"time":…,"title":…}.
- At most 6 changes. Nothing saves until he presses Apply, so say "I've lined up" rather than "I've done".

His data now:
${JSON.stringify(ctx)}

Recent chat:
${turns || '(none)'}

Shan: ${message}

Reply with only JSON: {"reply":"<your short answer>","changes":[…]}`
}
