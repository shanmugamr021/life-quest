// Google sign-in: one popup gives identity and access to files this app creates in Drive (same pattern as Interview Quest).
import { currentEmail, getClientId } from './auth'

/** drive.file: the app can only see files and folders it created itself, never the rest of the Drive. */
export const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

let token: { value: string; expires: number } | null = null
export const currentToken = () => (token && token.expires > Date.now() ? token.value : null)
export const clearToken = () => { token = null }

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Google sign-in. Check your connection.'))
    document.head.appendChild(s)
  })
}

export type TokenMode = 'none' | 'quiet' | 'consent'

/** Opens the Google window (must follow a click or key press). */
export async function requestToken(mode: TokenMode = 'consent'): Promise<string> {
  const clientId = getClientId()
  if (!clientId) throw new Error('Google sign-in is not set up yet')
  await loadGis()
  return new Promise((resolve, reject) => {
    const giveUp = setTimeout(() => reject(new Error('Google did not answer. Allow pop-ups for this site, finish the Google window and tick Google Drive, then try again.')), 120000)
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      hint: currentEmail() || undefined,
      callback: r => {
        clearTimeout(giveUp)
        if (!r.access_token) return reject(new Error(r.error ? `Sign-in failed (${r.error})` : 'Sign-in failed'))
        if (!window.google!.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
          return reject(new Error('The Google Drive box was not ticked. Sign in again and tick it so your records can be saved.'))
        }
        token = { value: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 - 60000 }
        resolve(r.access_token)
      },
      error_callback: e => {
        clearTimeout(giveUp)
        reject(new Error(e.type === 'popup_closed' ? 'The Google window was closed before finishing.' : e.type === 'popup_failed_to_open' ? 'The Google window was blocked. Allow pop-ups for this site and try again.' : `Sign-in failed (${e.type})`))
      },
    })
    client.requestAccessToken({ prompt: mode === 'consent' ? 'consent' : mode === 'none' ? 'none' : '' })
  })
}

export interface GoogleProfile { sub: string; name?: string; email?: string; picture?: string }

export async function fetchProfile(accessToken: string): Promise<GoogleProfile> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!res.ok) throw new Error(`Could not read your Google profile (${res.status})`)
  return res.json() as Promise<GoogleProfile>
}
