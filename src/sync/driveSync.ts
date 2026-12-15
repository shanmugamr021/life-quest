// Saves the full record to a visible "Life Quest" folder in your Google Drive (same pattern as Interview Quest).
// Files: life.json (everything), activity-log.csv (every logged change, opens in Sheets), Backups/life-YYYY-MM-DD.json (one per day, never deleted).
// Scope is drive.file: the app only sees files and folders it created.
import { useSyncExternalStore } from 'react'
import { clearToken, currentToken, requestToken, type TokenMode } from '../auth/googleToken'
import { lifeSnapshot, logCsv, mergeLife, onLifeChange } from '../store'
import { refreshJournal } from './journal'

const API = 'https://www.googleapis.com'
const FOLDER_NAME = 'Life Quest'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const DATA_FILE = 'life.json'
const LOG_FILE = 'activity-log.csv'
const APP_PROP = { app: 'life-quest' }

export interface SyncState { syncing: boolean; connecting: boolean; lastAt: number | null; error: string; folderId: string }

let stop: (() => void) | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let folderId = ''
let backupsId = ''
let backedUpDay = ''
let state: SyncState = { syncing: false, connecting: false, lastAt: null, error: '', folderId: '' }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()) }

export const isSyncing = () => state.syncing
export const useSyncState = (): SyncState => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => state)
export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`

async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const token = currentToken()
  if (!token) throw new Error('Drive access expired')
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  if (res.status === 401) { clearToken(); throw new Error('Drive access expired') }
  if (res.status === 403) throw new Error('Google Drive refused access (403). Sign out, sign in again and tick the Drive permission.')
  if (!res.ok) throw new Error(`Drive error ${res.status}`)
  return res
}

const list = async (q: string) =>
  ((await (await authed(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('files(id,name)')}&pageSize=100`)).json()) as { files: { id: string; name: string }[] }).files

async function ensureFolder(name: string, parent?: string): Promise<string> {
  const inParent = parent ? ` and '${parent}' in parents` : ''
  const found = await list(`mimeType='${FOLDER_MIME}' and name='${name}' and trashed=false${inParent}`)
  if (found[0]) return found[0].id
  const meta = { name, mimeType: FOLDER_MIME, parents: parent ? [parent] : undefined, appProperties: APP_PROP }
  const res = await authed('/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) })
  return ((await res.json()) as { id: string }).id
}

/** Create or overwrite a file inside a folder. */
async function upsert(name: string, parent: string, body: string, mime: string) {
  const found = await list(`name='${name}' and '${parent}' in parents and trashed=false`)
  if (found[0]) {
    await authed(`/upload/drive/v3/files/${found[0].id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': mime }, body })
    return
  }
  const boundary = 'lq' + Math.random().toString(36).slice(2)
  const meta = JSON.stringify({ name, parents: [parent], mimeType: mime, appProperties: APP_PROP })
  const multipart = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${body}\r\n--${boundary}--`
  await authed('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart })
}

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

async function push() {
  const body = lifeSnapshot()
  await upsert(DATA_FILE, folderId, body, 'application/json')
  await upsert(LOG_FILE, folderId, logCsv(), 'text/csv')
  const day = localDay()
  if (backedUpDay !== day) {
    await upsert(`life-${day}.json`, backupsId, body, 'application/json')
    backedUpDay = day
  }
  set({ lastAt: Date.now(), error: '' })
}

async function pull() {
  const found = await list(`name='${DATA_FILE}' and '${folderId}' in parents and trashed=false`)
  if (found[0]) mergeLife(await (await authed(`/drive/v3/files/${found[0].id}?alt=media`)).text())
}

const flush = () => { clearTimeout(timer); timer = undefined; push().catch(e => set({ error: (e as Error).message, syncing: false })) }
const onHide = () => { if (document.visibilityState === 'hidden' && timer) flush() }

/** Merge the Drive copy, save ours, then keep saving after each change. Needs a valid token. */
export async function startSync() {
  try {
    folderId = await ensureFolder(FOLDER_NAME)
    backupsId = await ensureFolder('Backups', folderId)
    set({ folderId })
    await pull()
    await push()
    stop?.()
    stop = onLifeChange(() => { clearTimeout(timer); timer = setTimeout(flush, 1500) })
    document.addEventListener('visibilitychange', onHide)
    set({ syncing: true, error: '' })
    refreshJournal()
  } catch (e) {
    set({ syncing: false, error: (e as Error).message })
    throw e
  }
}

export type ResumeMode = 'auto' | 'reconnect' | 'consent'
const TOKEN_MODE: Record<ResumeMode, TokenMode> = { auto: 'none', reconnect: 'quiet', consent: 'consent' }
let inflight: Promise<void> | null = null

/** Get a fresh token, then sync again. Must follow a click or key press (Google only opens its window from one). */
export function resumeSync(mode: ResumeMode = 'reconnect'): Promise<void> {
  inflight ??= doResume(mode).finally(() => { inflight = null })
  return inflight
}

async function doResume(mode: ResumeMode) {
  set({ connecting: true, error: '' })
  try {
    if (!currentToken()) await requestToken(TOKEN_MODE[mode])
    await startSync()
    set({ connecting: false })
  } catch (e) {
    set({ syncing: false, connecting: false, error: mode === 'auto' ? '' : (e as Error).message })
    if (mode !== 'auto') throw e
  }
}

export function stopSync() {
  stop?.(); stop = null
  clearTimeout(timer); timer = undefined
  document.removeEventListener('visibilitychange', onHide)
  clearToken()
  folderId = ''; backupsId = ''; backedUpDay = ''
  set({ syncing: false, connecting: false, lastAt: null, error: '', folderId: '' })
}
