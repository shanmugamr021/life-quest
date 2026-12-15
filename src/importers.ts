// Turns files you already have into tracker records: a Bookmory CSV export, the interview sheet
// (downloaded as CSV) or a Life Quest starter file (JSON). Nothing personal lives in this repo.
import type { AgendaItem, Objective, Rec, RecKind } from './data'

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

export interface Starter { records?: In[]; story?: Objective[]; agenda?: (Omit<AgendaItem, 'id'> & { id?: string })[] }
export function fromStarter(text: string): Starter {
  const j = JSON.parse(text) as Starter
  if (!j || typeof j !== 'object' || (!Array.isArray(j.records) && !Array.isArray(j.story) && !Array.isArray(j.agenda))) throw new Error('This JSON has no records, story or agenda.')
  return {
    records: (j.records ?? []).filter(r => r && typeof r.title === 'string' && typeof r.kind === 'string').slice(0, 2000),
    story: (j.story ?? []).filter(o => o && typeof o.id === 'string' && typeof o.title === 'string').map(o => ({ id: o.id, title: o.title, detail: String(o.detail ?? ''), when: o.when, done: Boolean(o.done), doneAt: o.doneAt, boss: Boolean(o.boss) })),
    agenda: (j.agenda ?? []).filter(a => a && typeof a.date === 'string' && typeof a.title === 'string').map(a => ({ date: a.date, time: String(a.time ?? 'Any time'), title: a.title, key: Boolean(a.key) })),
  }
}
