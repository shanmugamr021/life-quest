// Turns files you already have into tracker records: a Bookmory CSV export, the interview sheet
// (downloaded as CSV), a Netflix viewing activity CSV, any watch or game list with a Title column,
// or a Life Quest starter file (JSON). Nothing personal lives in this repo.
import { CONF_STAT, CONFIDANTS, STATS, type Cast, type AgendaItem, type GymPlan, type Objective, type Per, type Rec, type RecKind, type Routine } from './data'

type In = Partial<Rec> & { kind: RecKind; title: string }

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  text = text.replace(/^﻿/, '')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false }
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim()))
}

// Some exports escape punctuation with a backslash (\! \# \~); drop those.
const clean = (s?: string) => (s ?? '').replace(/\\(.)/g, '$1').trim()
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
const pad = (n: number) => String(n).padStart(2, '0')
const mdy = (s: string) => { const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${pad(+m[1])}-${pad(+m[2])}` : undefined }
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const dmy = (s: string) => { const m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/); if (!m) return undefined; const mo = MON.indexOf(m[2].toLowerCase()); return mo < 0 ? undefined : `${m[3]}-${pad(mo + 1)}-${pad(+m[1])}` }

function table(text: string) {
  const rows = parseCsv(text)
  const head = (rows[0] ?? []).map(h => clean(h).toLowerCase())
  const col = (name: string) => head.findIndex(h => h === name.toLowerCase() || h.startsWith(name.toLowerCase()))
  return { head, rows: rows.slice(1), col }
}

export const looksLikeBookmory = (text: string) => { const h = table(text).head; return h.includes('title') && h.some(x => x === 'read status') }
export const looksLikeInterviews = (text: string) => { const h = table(text).head; return h.includes('company') && h.includes('role') }

export function fromBookmory(text: string): In[] {
  const { rows, col } = table(text)
  const c = { t: col('title'), a: col('authors'), st: col('read status'), per: col('reading log 1 - read period'), rt: col('reading log 1 - star ratings'), cm: col('reading log 1 - comment'), pg: col('total pages'), tags: col('tags in use') }
  const out = new Map<string, In>()
  const rankOf = (s: string) => ['to read', 'dropped', 'reading', 'finished'].indexOf(s)
  for (const r of rows) {
    const title = clean(r[c.t]); if (!title) continue
    const author = clean(r[c.a])
    const raw = clean(r[c.st]).toLowerCase()
    const status = raw.startsWith("i've read") || raw.startsWith('read') && !raw.startsWith('reading') ? 'finished' : raw.startsWith('reading') ? 'reading' : raw.includes('drop') || raw.includes('stop') ? 'dropped' : 'to read'
    const [a, b] = clean(r[c.per]).split('~').map(x => x.trim())
    const rating = parseFloat(clean(r[c.rt]))
    const pages = parseInt(clean(r[c.pg]).replace(/[^\d]/g, ''), 10)
    const rec: In = {
      id: 'bk-' + hash(title.toLowerCase() + '|' + author.toLowerCase()), kind: 'book', title, sub: author || undefined, status,
      start: a ? mdy(a) : undefined, date: status === 'finished' && b ? mdy(b) : undefined,
      rating: isFinite(rating) ? rating : undefined, review: clean(r[c.cm]) || undefined,
      total: isFinite(pages) && pages > 0 ? pages : undefined, progress: status === 'finished' && pages > 0 ? pages : undefined,
      tags: clean(r[c.tags]).replace(/#/g, '').split(/\s+/).filter(Boolean).slice(0, 6).join(', ') || undefined,
    }
    const prev = out.get(rec.id!)
    // The same book can appear twice; keep the furthest along and the latest finish.
    if (!prev || rankOf(status) > rankOf(prev.status!) || (status === prev.status && (rec.date ?? '') > (prev.date ?? ''))) out.set(rec.id!, { ...prev, ...Object.fromEntries(Object.entries(rec).filter(([, v]) => v !== undefined)) } as In)
  }
  return [...out.values()]
}

export function fromInterviews(text: string): In[] {
  const { rows, col } = table(text)
  const c = { co: col('company'), ro: col('role'), dt: col('date'), rd: col('round'), mo: col('mode'), st: col('status'), nx: col('next step') }
  const map: Record<string, string> = { done: 'attended', scheduled: 'scheduled', 'awaiting result': 'awaiting result', cancelled: 'cancelled', rejected: 'rejected', selected: 'offer', 'to be scheduled': 'to schedule', cleared: 'cleared', offer: 'offer' }
  return rows.map(r => {
    const company = clean(r[c.co]); if (!company) return null
    const when = clean(r[c.dt]); const date = dmy(when)
    const st = clean(r[c.st]).toLowerCase()
    const next = clean(r[c.nx])
    const status = st === 'done' && /clear/i.test(next) ? 'cleared' : map[st] ?? (st === 'unknown' ? 'attended' : 'scheduled')
    return {
      id: 'iv-' + hash(company.toLowerCase() + '|' + clean(r[c.rd]).toLowerCase() + '|' + (date ?? when)), kind: 'interview' as const, title: company,
      sub: [clean(r[c.ro]), clean(r[c.rd])].filter(Boolean).join(' · ') || undefined, status, date,
      notes: [when && !date ? when : '', clean(r[c.mo]), next].filter(Boolean).join(' · ') || undefined,
    }
  }).filter(Boolean) as In[]
}

export interface Starter { records?: In[]; story?: Objective[]; agenda?: (Omit<AgendaItem, 'id'> & { id?: string })[]; gym?: GymPlan; routines?: (Routine & { replaces?: string[] })[]; patches?: TodoPatch[]; cast?: Cast[]; storyFocus?: string }
/** A change to a to-do you already have, by its id: only the fields given change (title, ticks and the rest stay yours). */
export interface TodoPatch { id: string; mins?: number; time?: string; prio?: Routine['prio']; days?: number[]; target?: number }
export function fromStarter(text: string): Starter {
  const j = JSON.parse(text) as Starter
  if (!j || typeof j !== 'object' || (!Array.isArray(j.records) && !Array.isArray(j.story) && !Array.isArray(j.agenda) && !Array.isArray(j.gym?.days) && !Array.isArray(j.routines) && !Array.isArray(j.cast))) throw new Error('This JSON has no records, story, agenda, gym plan, to-do list or story cast.')
  return {
    records: (j.records ?? []).filter(r => r && typeof r.title === 'string' && typeof r.kind === 'string').slice(0, 2000)
      .map(r => Array.isArray(r.queue) ? { ...r, queue: r.queue.filter(q => q && typeof q.id === 'string' && typeof q.title === 'string').slice(0, 300).map(q => ({ id: q.id.slice(0, 60), title: q.title.slice(0, 200), ...(typeof q.done === 'string' ? { done: q.done.slice(0, 10) } : {}) })) } : r),
    story: (j.story ?? []).filter(o => o && typeof o.id === 'string' && typeof o.title === 'string').map(o => ({ id: o.id, title: o.title, detail: String(o.detail ?? ''), when: o.when, done: Boolean(o.done), doneAt: o.doneAt, boss: Boolean(o.boss) })),
    agenda: (j.agenda ?? []).filter(a => a && typeof a.date === 'string' && typeof a.title === 'string').map(a => ({ date: a.date, time: String(a.time ?? 'Any time'), title: a.title, key: Boolean(a.key) })),
    gym: gymPlan(j.gym),
    routines: routines(j.routines),
    patches: (Array.isArray(j.routines) ? j.routines as unknown as Record<string, unknown>[] : []).filter(r => r && typeof r.id === 'string' && typeof r.title !== 'string').slice(0, 100).map(r => ({
      id: r.id as string,
      mins: Number(r.mins) > 0 && Number(r.mins) <= 600 ? Math.round(Number(r.mins)) : undefined,
      time: typeof r.time === 'string' ? r.time.slice(0, 20) : undefined,
      prio: r.prio === 'high' || r.prio === 'medium' || r.prio === 'low' ? r.prio : undefined,
      days: dayList(r.days),
      target: Number(r.target) >= 1 && Number(r.target) <= 31 ? Math.round(Number(r.target)) : undefined,
    })),
    cast: castList(j.cast),
    storyFocus: typeof j.storyFocus === 'string' ? j.storyFocus.slice(0, 80) : undefined,
  }
}

const str = (v: unknown, n: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined
/** Story cast from a starter file: id, name, story (record id or title), and optional Tamil name, role, arc, romance pair and played scenes. */
export function castList(v: unknown): Cast[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = (v as Record<string, unknown>[]).filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.story === 'string').slice(0, 100).map(c => ({
    id: (c.id as string).slice(0, 60), name: (c.name as string).slice(0, 60), story: (c.story as string).slice(0, 200),
    alt: str(c.alt, 60), role: str(c.role, 200), arc: str(c.arc, 1000), pair: str(c.pair, 60),
    scenes: (Array.isArray(c.scenes) ? c.scenes as Record<string, unknown>[] : []).filter(x => x && typeof x.at === 'string').slice(0, 500).map(x => ({ at: (x.at as string).slice(0, 10), ...(str(x.note, 500) ? { note: str(x.note, 500) } : {}) })),
  }))
  return out.length ? out : undefined
}

/** A gym plan from a starter file: days with exercises, sets and reps. */
export function gymPlan(g: unknown): GymPlan | undefined {
  const o = g as GymPlan | undefined
  if (!o || !Array.isArray(o.days)) return undefined
  const days = o.days.filter(d => d && typeof d.focus === 'string').slice(0, 14).map((d, i) => ({
    id: typeof d.id === 'string' ? d.id : `d${i + 1}`, name: String(d.name ?? `Day ${i + 1}`).slice(0, 40), focus: d.focus.slice(0, 80),
    exercises: (Array.isArray(d.exercises) ? d.exercises : []).filter(e => e && typeof e.name === 'string').slice(0, 30)
      .map(e => ({ name: e.name.slice(0, 80), sets: typeof e.sets === 'number' ? e.sets : undefined, reps: e.reps === undefined ? undefined : String(e.reps).slice(0, 30) })),
  }))
  return days.length ? { days, time: typeof o.time === 'string' ? o.time : undefined, start: typeof o.start === 'string' ? o.start : undefined } : undefined
}

/** Netflix "viewing activity" download: Title,Date. Episodes of one show become one record with an episode count. */
export const looksLikeNetflix = (text: string) => { const h = table(text).head; return h.length <= 3 && h[0] === 'title' && h[1] === 'date' }
export function fromNetflix(text: string): In[] {
  const { rows } = table(text)
  const by = new Map<string, { n: number; first: string; last: string; series: boolean }>()
  for (const r of rows) {
    const t = clean(r[0]); if (!t) continue
    const parts = t.split(': ')
    const series = parts.length > 2 || /season|series|episode|part \d|chapter|limited/i.test(parts.slice(1).join(' '))
    const name = series ? parts[0] : t
    const d = mdy(clean(r[1])) ?? isoish(clean(r[1])) ?? ''
    const o = by.get(name) ?? { n: 0, first: d, last: d, series }
    o.n++; if (d && (!o.first || d < o.first)) o.first = d; if (d > o.last) o.last = d
    by.set(name, o)
  }
  return [...by].map(([title, o]) => ({ id: 'wt-' + hash(title.toLowerCase()), kind: 'watch' as const, title, sub: o.series ? 'Series (Netflix)' : 'Movie (Netflix)', status: 'watched', date: o.last || undefined, start: o.first || undefined, progress: o.series ? o.n : undefined }))
}
const isoish = (s: string): string | undefined => { if (!s) return undefined; const a = mdy(s); if (a) return a; const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; const n = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/); return n ? `20${n[3]}-${pad(+n[1])}-${pad(+n[2])}` : dmy(s) }

/** Any list you write or export yourself: a Title column, plus any of Type, Status, Date, Rating, Platform, Review.
 *  Type "game" (or a platform like PS5) makes a game; anything else is a movie, series or anime. */
export const looksLikeList = (text: string) => { const h = table(text).head; return h.includes('title') && h.some(x => ['type', 'status', 'date', 'rating', 'platform', 'kind', 'watched', 'played'].includes(x)) }
export function fromList(text: string): In[] {
  const { rows, col } = table(text)
  const c = { t: col('title'), ty: Math.max(col('type'), col('kind')), st: col('status'), dt: Math.max(col('date'), col('watched'), col('played')), ra: col('rating'), pf: col('platform'), rv: Math.max(col('review'), col('notes')) }
  const get = (r: string[], i: number) => (i >= 0 ? clean(r[i]) : '')
  return rows.map(r => {
    const title = get(r, c.t); if (!title) return null
    const type = get(r, c.ty).toLowerCase(), pf = get(r, c.pf)
    const game = /game|ps[345]|playstation|xbox|switch|steam|pc game/i.test(type + ' ' + pf)
    const kind: RecKind = game ? 'game' : 'watch'
    const st = get(r, c.st).toLowerCase()
    const ok = game ? ['to play', 'playing', 'played', 'finished', 'platinum', 'dropped'] : ['to watch', 'watching', 'watched', 'dropped']
    const status = ok.includes(st) ? st : st === 'completed' || st === 'done' ? (game ? 'finished' : 'watched') : game ? 'played' : 'watched'
    let rating = Number(get(r, c.ra)); if (!isFinite(rating) || !get(r, c.ra)) rating = NaN; else if (rating > 5) rating = Math.round(rating) / 2
    const sub = game ? pf || undefined : [type ? type[0].toUpperCase() + type.slice(1) : '', pf].filter(Boolean).join(' · ') || undefined
    return { id: (game ? 'gm-' : 'wt-') + hash(title.toLowerCase()), kind, title, sub, status, date: isoish(get(r, c.dt)), rating: isNaN(rating) ? undefined : rating, review: get(r, c.rv) || undefined }
  }).filter(Boolean) as In[]
}

/** To-do items from a starter file. Unknown channels or stats are dropped or defaulted. */
const dayList = (d: unknown) => Array.isArray(d) ? [...new Set(d.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))].sort() : undefined
export function routines(list: unknown): (Routine & { replaces?: string[] })[] {
  if (!Array.isArray(list)) return []
  const pers: Per[] = ['day', 'week', 'month', 'once']
  return (list as Partial<Routine>[]).filter(r => r && typeof r.title === 'string' && CONFIDANTS.some(c => c.id === r.conf)).slice(0, 40).map((r, i) => ({
    id: typeof r.id === 'string' ? r.id : `rt-${i}`, title: r.title!.slice(0, 80), conf: r.conf!,
    stat: STATS.some(x => x.id === r.stat) ? r.stat! : CONF_STAT[r.conf!] ?? 'charm',
    per: pers.includes(r.per as Per) ? r.per as Per : 'week', target: r.per === 'once' ? 1 : Math.min(31, Math.max(1, Math.round(Number(r.target) || 1))),
    due: r.per === 'once' && typeof r.due === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.due) ? r.due : undefined,
    time: typeof r.time === 'string' ? r.time.slice(0, 20) : undefined, prio: r.prio === 'high' || r.prio === 'medium' || r.prio === 'low' ? r.prio : undefined, mins: Number(r.mins) > 0 && Number(r.mins) <= 600 ? Math.round(Number(r.mins)) : undefined, days: dayList(r.days), replaces: Array.isArray((r as { replaces?: unknown }).replaces) ? ((r as { replaces: unknown[] }).replaces).filter((x): x is string => typeof x === 'string').slice(0, 10) : undefined, auto: r.auto === 'workout' || r.auto === 'event' ? r.auto : undefined,
    done: Array.isArray(r.done) ? r.done.filter(d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)) : [], updatedAt: 0,
  }))
}

/** A story library JSON ({ stories: [{ title, slug, status, status_note, chapters: [{ number, title, text }] }] }), as the
 *  story-writing channel packs it. Every chapter's text comes in exactly as written. */
interface LibStory { title?: string; slug?: string; status?: string; status_note?: string; chapters?: { number?: number; title?: string; text?: string; language?: string }[] }
export const looksLikeLibrary = (j: unknown): j is { stories: LibStory[] } => !!j && typeof j === 'object' && Array.isArray((j as { stories?: unknown }).stories)
export function fromLibrary(j: { stories: LibStory[] }): In[] {
  return j.stories.filter(x => x && typeof x.title === 'string').slice(0, 200).map(x => {
    const slug = (x.slug || x.title!).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
    const st = (x.status ?? '').toLowerCase()
    const status = /published/.test(st) ? 'published' : /submitted|sent to|entered/.test(st) ? 'submitted' : /parked|on hold/.test(st) ? 'parked' : /finished|complete|ready|final/.test(st) ? 'revising' : /idea|only plans|not started/.test(st) ? 'idea' : 'drafting'
    const chs = (x.chapters ?? []).filter(c => c && typeof c.text === 'string').sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
    return {
      id: 'wr-' + slug, kind: 'writing' as const, title: x.title!, status, short: /short story/.test(st) || undefined,
      notes: [x.status, x.status_note].filter(Boolean).join('\n\n') || undefined,
      chapters: chs.map((c, i) => ({ id: `wr-${slug}-${c.number ?? i + 1}`, title: c.title || `Chapter ${c.number ?? i + 1}`, text: c.text, lang: typeof c.language === 'string' ? c.language.slice(0, 8) : undefined, at: '' })),
    }
  })
}
