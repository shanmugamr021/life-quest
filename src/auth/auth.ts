// Google sign-in state. Browser only: the profile comes from Google's userinfo endpoint.
import { useSyncExternalStore } from 'react'
import { startSync, stopSync } from '../sync/driveSync'
import { loadForUser } from '../store'
import { fetchProfile, requestToken } from './googleToken'
import { freshDemo, isDemo, seedDemo } from '../demo'

export interface User { sub: string; name: string; email: string; picture?: string }

const USER_KEY = 'life-quest-user-v1'
const CLIENT_KEY = 'life-quest-google-client-id'
const DAY = 86400000
const SIGNED_IN_DAYS = 180

/** Client ID: set at build time (VITE_GOOGLE_CLIENT_ID) or pasted once in the app. It is public by design. */
export const getClientId = (): string => {
  const built = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
  if (built) return built
  try { return localStorage.getItem(CLIENT_KEY) ?? '' } catch { return '' }
}
export const setClientId = (id: string) => { try { localStorage.setItem(CLIENT_KEY, id.trim()) } catch { /* ignore */ } notify() }
export const clientIdIsBuiltIn = () => Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)

function keepSignedIn(u: User) {
  try { localStorage.setItem(USER_KEY, JSON.stringify({ user: u, until: Date.now() + SIGNED_IN_DAYS * DAY })) } catch { /* ignore */ }
}
function readUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    const { user, until } = JSON.parse(raw) as { user: User; until: number }
    return until > Date.now() ? user : null
  } catch { return null }
}

let user: User | null = isDemo() ? { sub: 'demo', name: 'Demo player', email: '' } : readUser()
if (user?.sub === 'demo') { freshDemo(); loadForUser('demo'); seedDemo() }
else if (user) { loadForUser(user.sub); keepSignedIn(user) }
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(l => l())

export const currentEmail = () => user?.email ?? ''
export const useUser = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => user)

/** One Google popup: identity + Drive access. Then load this account's records and start saving to Drive. */
export async function signInWithGoogle() {
  const accessToken = await requestToken()
  const p = await fetchProfile(accessToken)
  user = { sub: p.sub, name: p.name ?? p.email ?? 'Player', email: p.email ?? '', picture: p.picture }
  keepSignedIn(user)
  loadForUser(user.sub)
  notify()
  startSync().catch(() => { /* the sync bar shows the error and a Retry button */ })
}

export function signOut() {
  if (user?.sub === 'demo') { location.href = location.pathname; return }
  user = null
  try { localStorage.removeItem(USER_KEY) } catch { /* ignore */ }
  stopSync()
  notify()
}
