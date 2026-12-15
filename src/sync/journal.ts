// Daily journal: a JSON file that Claude writes to your Drive once a day from your Claude Duet chats.
// The app only sees files it made (drive.file), so you link the journal once with Google's file picker;
// after that the app reads it each time it opens and applies each new day once.
import { useSyncExternalStore } from 'react'
import { currentToken } from '../auth/googleToken'
import { getClientId } from '../auth/auth'
import { applyJournal, setJournalFile, getJournalFile } from '../store'
import type { JournalDay } from '../data'

const API_KEY_KEY = 'life-quest-google-api-key'
export const getApiKey = (): string => {
  const built = import.meta.env.VITE_GOOGLE_API_KEY as string | undefined
  if (built) return built
  try { return localStorage.getItem(API_KEY_KEY) ?? '' } catch { return '' }
}
export const setApiKey = (k: string) => { try { localStorage.setItem(API_KEY_KEY, k.trim()) } catch { /* ignore */ } set({}) }

/** The Cloud project number is the number at the start of the OAuth client ID. */
const appId = () => getClientId().split('-')[0]

interface JState { days: JournalDay[]; error: string; loading: boolean; lastAt: number | null }
let state: JState = { days: [], error: '', loading: false, lastAt: null }
const listeners = new Set<() => void>()
const set = (p: Partial<JState>) => { state = { ...state, ...p }; listeners.forEach(l => l()) }
export const useJournal = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => state)

/** Read the linked journal file and apply any day not applied yet. */
export async function refreshJournal() {
  const id = getJournalFile()
  const token = currentToken()
  if (!id || !token) return
  set({ loading: true, error: '' })
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, { headers: { Authorization: `Bearer ${token}` } })
    if (res.status === 404 || res.status === 403) throw new Error('The app can no longer read the journal file. Link it again.')
    if (!res.ok) throw new Error(`Drive error ${res.status} reading the journal`)
    const data = (await res.json()) as { days?: JournalDay[] }
    const days = Array.isArray(data.days) ? data.days.filter(d => d && typeof d.date === 'string') : []
    days.sort((a, b) => b.date.localeCompare(a.date))
    applyJournal(days)
    set({ days, loading: false, lastAt: Date.now() })
  } catch (e) {
    set({ loading: false, error: (e as Error).message })
  }
}

type PickerNS = {
  DocsView: new (viewId?: string) => { setQuery(q: string): unknown; setMimeTypes(m: string): unknown }
  ViewId: { DOCS: string }
  PickerBuilder: new () => {
    addView(v: unknown): PickerB; setOAuthToken(t: string): PickerB; setDeveloperKey(k: string): PickerB
    setAppId(a: string): PickerB; setCallback(f: (d: { action: string; docs?: { id: string; name: string }[] }) => void): PickerB; build(): { setVisible(v: boolean): void }
  }
  Action: { PICKED: string; CANCEL: string }
}
type PickerB = InstanceType<PickerNS['PickerBuilder']>
type Gapi = { load(name: string, cb: () => void): void }

function loadPicker(): Promise<PickerNS> {
  const w = window as unknown as { gapi?: Gapi; google?: { picker?: PickerNS } }
  if (w.google?.picker) return Promise.resolve(w.google.picker)
  return new Promise((resolve, reject) => {
    const done = () => w.gapi!.load('picker', () => w.google?.picker ? resolve(w.google.picker) : reject(new Error('Google file picker did not load')))
    if (w.gapi) return done()
    const s = document.createElement('script')
    s.src = 'https://apis.google.com/js/api.js'
    s.onload = done
    s.onerror = () => reject(new Error('Could not load the Google file picker. Check your connection.'))
    document.head.appendChild(s)
  })
}

/** Opens Google's picker so you can choose the journal file once. Must follow a click. */
export async function linkJournal() {
  const token = currentToken()
  if (!token) throw new Error('Reconnect Drive first, then link the journal.')
  if (!getApiKey()) throw new Error('Add the Google API key first.')
  const P = await loadPicker()
  const view = new P.DocsView(P.ViewId.DOCS)
  view.setQuery('Life Quest journal')
  return new Promise<void>((resolve) => {
    new P.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(getApiKey()).setAppId(appId())
      .setCallback(d => {
        if (d.action === P.Action.PICKED && d.docs?.[0]) { setJournalFile(d.docs[0].id, d.docs[0].name); refreshJournal().finally(resolve) }
        else if (d.action === P.Action.CANCEL) resolve()
      }).build().setVisible(true)
  })
}
