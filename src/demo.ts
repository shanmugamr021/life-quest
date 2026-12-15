// Demo mode (?demo in the address): a made-up player, so every screen can be seen without signing in.
// Nothing here is anyone's real data, nothing is saved to Drive, and it never touches a signed-in account.
import type { GymPlan, Routine } from './data'
import { importRecords, lifeSnapshot, logSleep, logWorkout, tickRoutine } from './store'

export const isDemo = () => { try { return new URLSearchParams(location.search).has('demo') } catch { return false } }

const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Bump when the demo data changes, so a browser that kept old demo data gets the new set. */
const DEMO_VERSION = '6'
export function freshDemo() {
  try {
    if (localStorage.getItem('life-quest-demo-version') === DEMO_VERSION) return
    localStorage.removeItem('life-quest-data-v1-demo')
    localStorage.setItem('life-quest-demo-version', DEMO_VERSION)
  } catch { /* ignore */ }
}

export function seedDemo() {
  if ((JSON.parse(lifeSnapshot()).records ?? []).length) return
  const gym: GymPlan = { time: '7:00 AM', start: day(-10), days: [
    { id: 'd1', name: 'Day 1', focus: 'Legs & Core', exercises: [{ name: 'Goblet Squat', sets: 3, reps: '12' }, { name: 'Lunges', sets: 3, reps: '10 each' }, { name: 'Plank', sets: 3, reps: '45 s' }] },
    { id: 'd2', name: 'Day 2', focus: 'Chest & Triceps', exercises: [{ name: 'Push-ups', sets: 3, reps: '15' }, { name: 'Dumbbell Press', sets: 3, reps: '10' }] },
    { id: 'd3', name: 'Day 3', focus: 'Back & Biceps', exercises: [{ name: 'Rows', sets: 3, reps: '12' }, { name: 'Curls', sets: 3, reps: '12' }] },
    { id: 'd4', name: 'Day 4', focus: 'Shoulders', exercises: [{ name: 'Overhead Press', sets: 3, reps: '10' }] },
    { id: 'd5', name: 'Day 5', focus: 'Full Body', exercises: [{ name: 'Deadlift', sets: 3, reps: '8' }] },
  ] }
  const r = (id: string, title: string, conf: string, per: Routine['per'], target: number, extra: Partial<Routine> = {}): Routine =>
    ({ id, title, conf, stat: 'charm', per, target, done: [], updatedAt: 0, ...extra } as Routine)
  const routines = [
    r('dm-gym', 'Gym session', 'gym', 'day', 1, { stat: 'guts', time: '7:00 AM', auto: 'workout', prio: 'high' }),
    r('dm-water', 'Drink water', 'self', 'day', 1, { stat: 'guts', time: '11:00 AM', prio: 'high' }),
    r('dm-care', 'Apply sunscreen', 'self', 'day', 1, { time: '8:45 AM', prio: 'medium' }),
    r('dm-read', 'Read a book', 'lit', 'day', 1, { stat: 'knowledge' }),
    r('dm-bed', 'Bedtime story', 'bed', 'day', 1, { stat: 'kindness' }),
    r('dm-write', 'Story writing time', 'write', 'week', 3, { time: '9:00 PM' }),
    r('dm-learn', 'Learning: algorithms', 'scaler', 'week', 5, { stat: 'knowledge' }),
    r('dm-run', 'Run', 'run', 'week', 3, { stat: 'guts' }),
    r('dm-watch', 'Watch a movie or anime', 'anime', 'week', 2, { stat: 'kindness' }),
    r('dm-contest', 'Finish a contest story', 'contest', 'month', 2),
    r('dm-o1', 'Send the application form', 'job', 'once', 1, { stat: 'proficiency', due: day(-2) }),
    r('dm-o2', 'Mock interview', 'job', 'once', 1, { stat: 'proficiency', due: day(0), time: '6:00 PM' }),
    r('dm-o3', 'Book launch in town', 'lit', 'once', 1, { due: day(3), time: '4:00 PM' }),
    r('dm-o4', 'Pick a race', 'run', 'once', 1, { stat: 'guts' }),
  ]
  const recs = [
    { kind: 'book' as const, title: 'The Hobbit', sub: 'J. R. R. Tolkien', status: 'finished', date: day(-20), rating: 4.5 },
    { kind: 'book' as const, title: 'Dune', sub: 'Frank Herbert', status: 'reading', progress: 220, total: 600 },
    { kind: 'book' as const, title: 'Sapiens', sub: 'Yuval Noah Harari', status: 'to read' },
    { kind: 'watch' as const, title: 'Spirited Away', sub: 'Anime film', status: 'watched', date: day(-5), rating: 5 },
    { kind: 'watch' as const, title: 'Frieren', sub: 'Anime series', status: 'watching', progress: 14, total: 28 },
    { kind: 'game' as const, title: 'Astro Bot', sub: 'PS5', status: 'platinum', date: day(-30), rating: 5 },
    { kind: 'game' as const, title: 'Elden Ring', sub: 'PS5', status: 'playing', progress: 40, total: 100 },
    { kind: 'interview' as const, title: 'Acme Corp', sub: '.NET developer, round 1', status: 'cleared', date: day(-3) },
    { kind: 'interview' as const, title: 'Globex', sub: 'Full stack, technical', status: 'scheduled', date: day(1) },
    { kind: 'writing' as const, title: 'The Lighthouse Keeper', sub: 'Novel', status: 'drafting', total: 6, target: 40000, due: day(120), chapters: [{ id: 'dm-c1', at: day(-4), title: 'Chapter 1', text: 'The lamp had not gone dark in forty years.', done: true, lang: 'en' }, { id: 'dm-c2', at: day(-1), title: 'Chapter 2', text: 'Then one night, it did.', lang: 'en' }], fixes: [{ id: 'dm-f1', text: 'Show the keeper before the storm', ch: 'Chapter 1', done: false }, { id: 'dm-f2', text: 'One voice for inner thoughts', done: false }], queue: [{ id: 'dm-q1', title: 'Ch 2: the night the lamp goes dark', done: day(-1) }, { id: 'dm-q2', title: 'Ch 3: Ravi arrives on the ferry' }, { id: 'dm-q3', title: 'Ch 3: Mira sees the lamp from the water' }, { id: 'dm-q4', title: 'Ch 4: the storm' }] },
    { kind: 'writing' as const, title: 'Paper Boats', sub: 'Short story', status: 'submitted', short: true, wc: 1200, contest: { name: 'Example monsoon story contest', deadline: day(-10), sent: day(-12), to: 'the contest editor' } },
    { kind: 'writing' as const, title: 'Rain Song', sub: 'Short story', status: 'revising', short: true, chapters: [{ id: 'dm-c3', at: day(-2), title: 'Rain Song', text: 'Every afternoon the rain came back to the same window.', lang: 'en' }], contest: { name: 'Example love story contest', deadline: day(20) } },
    { kind: 'event' as const, title: 'Poetry evening', sub: 'Town library', status: 'attended', date: day(-8) },
    { kind: 'project' as const, title: 'Life Quest', sub: 'React', status: 'active', progress: 70, total: 100 },
    { kind: 'cert' as const, title: 'Cloud fundamentals', sub: 'Example Institute', status: 'earned', date: day(-60) },
  ]
  importRecords(recs, 'demo data', {
    story: [
      { id: 'dm-s1', title: 'Update the resume', detail: 'Done last week', done: true, doneAt: day(-6) },
      { id: 'dm-s2', title: 'Clear round 1', detail: 'Acme Corp', done: true, doneAt: day(-3) },
      { id: 'dm-s3', title: 'Technical round', detail: `Globex, ${day(1)}`, when: `${day(1)}T10:00`, done: false },
      { id: 'dm-s4', title: 'Get the offer', detail: 'The final boss', done: false, boss: true },
    ],
    agenda: [
      { date: day(0), time: '6:00 PM', title: 'Mock interview', key: true },
      { date: day(1), time: '10:00 AM', title: 'Globex technical round', key: true },
      { date: day(3), time: '4:00 PM', title: 'Book launch in town' },
    ],
    gym, routines,
    cast: [
      { id: 'dm-cast-keeper', name: 'Keeper', story: 'The Lighthouse Keeper', role: 'The old keeper of the lamp', arc: 'Has kept the lamp lit for forty years; the night it goes dark is where the story turns.', scenes: [{ at: day(-3), note: 'Climbed the tower in the storm' }] },
      { id: 'dm-cast-mira', name: 'Mira', story: 'The Lighthouse Keeper', role: 'The ferry pilot', pair: 'dm-cast-ravi', arc: 'Crosses to the island every week and starts to notice the lamp.', scenes: [] },
      { id: 'dm-cast-ravi', name: 'Ravi', story: 'The Lighthouse Keeper', role: "The keeper's grandson", pair: 'dm-cast-mira', arc: 'Comes back to the island to take over the lamp.', scenes: [{ at: day(-2) }, { at: day(-1) }] },
    ],
  })
  logWorkout(gym.days[0], day(-2), gym.days[0].exercises.map(e => ({ name: e.name, sets: e.sets, reps: e.reps, done: true, weight: '10', note: '' })), '')
  logWorkout(gym.days[1], day(-1), gym.days[1].exercises.map(e => ({ name: e.name, sets: e.sets, reps: e.reps, done: true, weight: '8', note: '' })), '')
  for (const [id, n] of [['dm-read', 0], ['dm-read', -1], ['dm-bed', -1], ['dm-write', -1], ['dm-learn', 0], ['dm-learn', -1], ['dm-run', -2], ['dm-contest', -9]] as const) tickRoutine(id, day(n), true)
  logSleep('bed', { date: day(-1), time: '23:10' })
  logSleep('wake', { date: day(0), time: '06:05' })
}
