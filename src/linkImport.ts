// Import links: https://…/life-quest/#import=<base64url of a gzipped file>.
// The data rides in the # part, which the browser never sends to any server. Opening such a link
// asks once before anything is imported, and the link is taken out of the address bar at once.
const KEY = 'life-quest-import-link'

/** Run before the app renders: keep the import data for after sign-in and clear it from the address bar. */
export function captureImportLink() {
  if (!location.hash.startsWith('#import=')) return
  try { sessionStorage.setItem(KEY, location.hash.slice(8)) } catch { /* private mode: nothing to keep */ }
  history.replaceState(null, '', location.pathname + location.search)
}
export function pendingImport() { try { return sessionStorage.getItem(KEY) } catch { return null } }
export function clearImport() { try { sessionStorage.removeItem(KEY) } catch { /* ignore */ } }

/** The file's text from the link's data. */
export async function decodeImport(data: string): Promise<string> {
  const b64 = decodeURIComponent(data).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4))
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
  const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))
  return await new Response(stream).text()
}

/** A short description of what an import holds, shown before it runs. */
export function describeImport(text: string): string {
  try {
    const j = JSON.parse(text)
    if (Array.isArray(j?.stories)) return `${j.stories.length} of your stories, with every chapter in full`
    const parts = [
      Array.isArray(j?.records) && `${j.records.length} records`,
      Array.isArray(j?.routines) && `${j.routines.length} to-do items`,
      Array.isArray(j?.gym?.days) && `a ${j.gym.days.length}-day gym plan`,
      Array.isArray(j?.agenda) && `${j.agenda.length} calendar items`,
      Array.isArray(j?.story) && `${j.story.length} main story objectives`,
    ].filter(Boolean)
    return parts.length ? parts.join(', ') : 'a Life Quest file'
  } catch { return 'a list file' }
}
