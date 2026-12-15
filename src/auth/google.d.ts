// Types for the parts of Google Identity Services this app uses (token flow).
interface GoogleTokenResponse { access_token?: string; expires_in?: number; error?: string }
interface GoogleTokenClient { requestAccessToken(o?: { prompt?: string }): void }

interface Window {
  google?: {
    accounts: {
      oauth2: {
        hasGrantedAllScopes(r: GoogleTokenResponse, ...scopes: string[]): boolean
        initTokenClient(c: { client_id: string; scope: string; hint?: string; callback: (r: GoogleTokenResponse) => void; error_callback?: (e: { type: string }) => void }): GoogleTokenClient
      }
    }
  }
}
