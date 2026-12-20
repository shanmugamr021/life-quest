// Fixed game data and the starting record. Ranks are a first guess; change them in the app.

export type StatId = 'knowledge' | 'guts' | 'proficiency' | 'kindness' | 'charm'

export const STATS: { id: StatId; name: string; ranks: string[]; src: string }[] = [
  { id: 'knowledge', name: 'Knowledge', ranks: ['Oblivious', 'Learned', 'Scholarly', 'Encyclopedic', 'Erudite'], src: 'Scaler DSA and SQL, Tamil and English reading' },
  { id: 'guts', name: 'Guts', ranks: ['Milquetoast', 'Bold', 'Staunch', 'Dauntless', 'Lionhearted'], src: 'Gym split at 7 AM, 5K under 50 minutes' },
  { id: 'proficiency', name: 'Proficiency', ranks: ['Bumbling', 'Decent', 'Skilled', 'Masterful', 'Transcendent'], src: 'Day job, interviews, Interview Quest' },
  { id: 'kindness', name: 'Kindness', ranks: ['Inoffensive', 'Considerate', 'Empathetic', 'Selfless', 'Angelic'], src: 'Family time, nightly bedtime stories' },
  { id: 'charm', name: 'Charm', ranks: ['Existent', 'Head-turning', 'Suave', 'Charismatic', 'Debonair'], src: 'Meeting people, story writing and contests' },
]

export const CONFIDANTS: { id: string; name: string; arcana: string }[] = [
  { id: 'job', name: 'Job search', arcana: 'Fool' },
  { id: 'work', name: 'Work', arcana: 'Magician' },
  { id: 'prep', name: 'Interview Quest app', arcana: 'Chariot' },
  { id: 'scaler', name: 'Scaler course', arcana: 'Hermit' },
  { id: 'gym', name: 'Gym', arcana: 'Strength' },
  { id: 'run', name: 'Marathon', arcana: 'Temperance' },
  { id: 'lit', name: 'Tamil literature', arcana: 'Priestess' },
  { id: 'write', name: 'Story writing', arcana: 'Star' },
  { id: 'contest', name: 'Story contests', arcana: 'Sun' },
  { id: 'bed', name: 'Bedtime stories', arcana: 'Empress' },
  { id: 'self', name: 'Self-care', arcana: 'Moon' },
  { id: 'social', name: 'Socialize', arcana: 'Lovers' },
  { id: 'money', name: 'Money', arcana: 'Hierophant' },
  { id: 'anime', name: 'Movies and anime', arcana: 'Devil' },
  { id: 'game', name: 'Gaming', arcana: 'Tower' },
]

export interface Objective { id: string; title: string; detail: string; when?: string; done: boolean; doneAt?: string; boss?: boolean }
export interface AgendaItem { id: string; date: string; time: string; title: string; key?: boolean }
export type EntryKind = 'log' | 'stat' | 'confidant' | 'story' | 'agenda' | 'journal' | 'record' | 'system'

/** Stories, story cast and books moved to the separate Story Desk app (Shan's choice, 20 Dec 2026). Their records stay in this file, hidden. */
export const STORY_DESK = 'https://shanmugamr021.github.io/story-desk/'
export const MOVED_KINDS: readonly string[] = ['writing', 'book']
/** Trackers: every book, watch, game, interview, event, project and certification is one record. */
export type RecKind = 'writing' | 'book' | 'watch' | 'game' | 'workout' | 'interview' | 'event' | 'project' | 'cert'
export interface KindInfo { id: RecKind; name: string; one: string; conf: string; stat: StatId; sub: string; statuses: string[]; done: string[]; active: string[]; unit?: string }
export const KINDS: KindInfo[] = [
  { id: 'writing', name: 'My writing', one: 'story', conf: 'write', stat: 'charm', sub: 'Language and kind', statuses: ['idea', 'drafting', 'revising', 'submitted', 'published', 'parked'], done: ['submitted', 'published'], active: ['drafting', 'revising'], unit: 'chapters' },
  { id: 'book', name: 'Books', one: 'book', conf: 'lit', stat: 'knowledge', sub: 'Author', statuses: ['to read', 'reading', 'finished', 'dropped'], done: ['finished'], active: ['reading'], unit: 'pages' },
  { id: 'watch', name: 'Watched', one: 'movie or show', conf: 'anime', stat: 'kindness', sub: 'Movie, anime or series', statuses: ['to watch', 'watching', 'watched', 'dropped'], done: ['watched'], active: ['watching'], unit: 'episodes' },
  { id: 'game', name: 'Games', one: 'game', conf: 'game', stat: 'guts', sub: 'Platform', statuses: ['to play', 'playing', 'played', 'finished', 'platinum', 'dropped'], done: ['played', 'finished', 'platinum'], active: ['playing'], unit: '% done' },
  { id: 'workout', name: 'Gym sessions', one: 'session', conf: 'gym', stat: 'guts', sub: 'Plan day', statuses: ['planned', 'done', 'skipped'], done: ['done'], active: ['planned'] },
  { id: 'interview', name: 'Interviews', one: 'interview', conf: 'job', stat: 'proficiency', sub: 'Role and round', statuses: ['to schedule', 'scheduled', 'attended', 'awaiting result', 'cleared', 'offer', 'rejected', 'cancelled'], done: ['attended', 'awaiting result', 'cleared', 'offer', 'rejected'], active: ['scheduled', 'to schedule'] },
  { id: 'event', name: 'Events', one: 'event', conf: 'social', stat: 'charm', sub: 'Place', statuses: ['planned', 'attended', 'missed'], done: ['attended'], active: ['planned'] },
  { id: 'project', name: 'Projects', one: 'project', conf: 'work', stat: 'proficiency', sub: 'Stack', statuses: ['idea', 'active', 'paused', 'shipped'], done: ['shipped'], active: ['active'], unit: '% done' },
  { id: 'cert', name: 'Certifications', one: 'certification', conf: 'scaler', stat: 'knowledge', sub: 'Issuer', statuses: ['planned', 'preparing', 'earned'], done: ['earned'], active: ['preparing'] },
]
export const kindInfo = (k: RecKind) => KINDS.find(x => x.id === k)!
/** A roleplay take on a scene, pasted back from the story chat. */
export interface Play { at: string; text: string }
export interface Chapter { id: string; title: string; note?: string; at: string; text?: string; status?: string; done?: boolean; lang?: string; plays?: Play[] }
/** One thing to improve in a story, optionally tied to a chapter by its title. */
export interface Fix { id: string; text: string; ch?: string; done: boolean }
/** Where a short story was sent: contest name, deadline, date sent, to whom, and the result. */
export interface Contest { name: string; deadline?: string; sent?: string; to?: string; result?: string }
export const words = (t?: string) => (t ?? '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
/** One step of a story's to-do: a scene to play or a chapter task, done on a date. */
export interface QueueItem { id: string; title: string; done?: string }
export interface Rec {
  id: string; kind: RecKind; title: string; sub?: string; status: string
  /** Main date: finished, attended or earned. YYYY-MM-DD. */ date?: string
  start?: string; rating?: number; review?: string; notes?: string
  progress?: number; total?: number; chapters?: Chapter[]; tags?: string; updatedAt: number
  /** Writing only: the story to-do, played one by one until the novel is complete. */ queue?: QueueItem[]
  /** Writing only: a short story (shelved apart), its contest, a word target and finish date, the to-improve list,
   *  and a word count for a story whose text is kept elsewhere. */
  short?: boolean; contest?: Contest; target?: number; due?: string; fixes?: Fix[]; wc?: number
  /** Writing only: the chat where you play this story's scenes (a claude.ai address). */ chat?: string
  /** Writing only, for the story library: a few lines on what the story is, where it stands, its Google Drive folder and its place in the list.
   *  The story files themselves stay in your Drive; only this summary and the link live in Life Quest. */
  summary?: string; state?: string; drive?: string; order?: number
}
/** One day of the gym plan, like "Day 1 · Legs & Core". Sets and reps are the target; each session logs what you did. */
export interface GymExercise { name: string; sets?: number; reps?: string }
export interface GymDay { id: string; name: string; focus: string; exercises: GymExercise[] }
export interface GymPlan { days: GymDay[]; time?: string; start?: string; updatedAt?: number }
/** A recurring goal on the to-do list: tick it on the days you do it. Meeting the target for the day, week or month earns +1 to its stat. */
/** How often a to-do repeats; 'once' is a one-time to-do with an optional due date. */
export type Per = 'day' | 'week' | 'month' | 'once'
export type Prio = 'high' | 'medium' | 'low'
export interface Routine { id: string; title: string; conf: string; stat: StatId; per: Per; target: number; time?: string; prio?: Prio; mins?: number; days?: number[]; due?: string; auto?: RecKind; done: string[]; skipped?: string[]; updatedAt: number }
/** Minutes after midnight for a time typed as "7:30 AM", "9 PM" or "21:30"; null when there is no time. */
export function timeOfDay(t?: string): number | null {
  const m = t?.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*([ap])?\.?\s*m?\.?$/i)
  if (!m) return null
  let h = +m[1]; const min = +(m[2] ?? 0); const ap = m[3]?.toLowerCase()
  if (h > 23 || min > 59) return null
  if (ap === 'p' && h < 12) h += 12
  if (ap === 'a' && h === 12) h = 0
  return h * 60 + min
}
/** "8:30 AM – 8:45 AM · 15 min" for a to-do with a start time and a length. */
export function timeSpan(time?: string, mins?: number): string {
  const s = timeOfDay(time)
  if (s === null) return time ?? (mins ? `${mins} min` : '')
  const f = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}` }
  return mins ? `${f(s)} – ${f(s + mins)} · ${mins} min` : f(s)
}
/** 0 for Monday … 6 for Sunday. */
export const weekday = (date: string) => (new Date(date + 'T00:00:00').getDay() + 6) % 7
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Is this to-do planned for that day? Daily ones are, unless their days leave it out; weekly and monthly ones only on the days picked for them; one-time ones on their due date. */
export function plannedOn(r: Routine, date: string): boolean {
  if (r.per === 'once') return r.due === date
  if (r.per === 'day') return !r.days?.length || r.days.includes(weekday(date))
  return !!r.days?.length && r.days.includes(weekday(date))
}
/** Which stat a channel's to-do feeds, unless you pick another. */
export const CONF_STAT: Record<string, StatId> = { job: 'proficiency', work: 'proficiency', prep: 'proficiency', money: 'proficiency', scaler: 'knowledge', lit: 'knowledge', gym: 'guts', run: 'guts', game: 'guts', write: 'charm', contest: 'charm', social: 'charm', bed: 'kindness', self: 'kindness', anime: 'kindness' }
export interface Entry { id: string; at: string; kind: EntryKind; text: string; stat?: StatId; confidant?: string; minutes?: number; note?: string }

export interface SleepDay { wake?: string; bed?: string; updatedAt: number }

/** A played scene with one of your characters: when, and an optional line on what happened. */
export interface CastScene { at: string; note?: string }
/** A character from one of your own stories. The rank grows with the scenes you play and the chapters they appear in. */
export interface Cast { id: string; name: string; alt?: string; story: string; role?: string; arc?: string; pair?: string; scenes: CastScene[]; updatedAt?: number }

export interface Life {
  v: 1
  updatedAt: number
  stats: Record<StatId, { rank: number; pts: number }>
  conf: Record<string, number>
  story: Objective[]
  agenda: AgendaItem[]
  log: Entry[]
  records?: Rec[]
  gym?: GymPlan
  routines?: Routine[]
  /** Wake-up and bedtime by date (HH:MM, 24-hour). A bedtime after midnight belongs to the evening before. */
  sleep?: Record<string, SleepDay>
  journal?: { fileId: string; name: string; applied: string[] }
  /** Characters from your own stories (Story cast). */
  cast?: Cast[]
  /** The story whose next scene goes on story-writing days. */
  storyFocus?: string
}

/** One day of the journal file Claude writes to Drive. Points and confidant steps are applied once per date. */
export interface JournalDay {
  date: string
  summary?: string
  items?: { area?: string; text: string }[]
  points?: { stat: StatId; n?: number; why?: string }[]
  confidants?: { id: string; step?: number; why?: string }[]
  /** Tracker records to add or update, matched by kind and title (and date for interviews and events). */
  records?: (Partial<Rec> & { kind: RecKind; title: string; chapter?: { title: string; note?: string } })[]
  /** To-do items done that day, by id or title. */
  todo?: string[]
}

export const seed = (): Life => ({
  v: 1,
  updatedAt: 0,
  stats: {
    knowledge: { rank: 3, pts: 4 }, guts: { rank: 2, pts: 3 }, proficiency: { rank: 3, pts: 5 },
    kindness: { rank: 3, pts: 6 }, charm: { rank: 2, pts: 2 },
  },
  conf: { job: 3, work: 4, prep: 3, scaler: 1, gym: 1, run: 2, lit: 5, write: 3, contest: 2, bed: 4, self: 1, social: 1, money: 1, anime: 2, game: 4 },
  story: [
    { id: 'pick', title: 'Choose the offer and give notice', detail: 'The final boss', done: false, boss: true },
  ],
  agenda: [],
  records: [],
  log: [],
})
