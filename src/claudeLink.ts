// Link with the Life Quest assistant page, a Claude page that can ask Claude. When Life Quest is opened from that
// page's "Open Life Quest linked to Claude" button, the two talk with postMessage: Life Quest sends the chat
// message with today's to-dos and trackers, the page asks Claude and sends back suggested changes.

/** The assistant page's own frame origin (it carries the page's fixed id), so no other page can pose as it. */
export const ASSISTANT_ORIGIN = 'https://38787268-4da7-4832-9cd3-12c58c3a430e.frame.claudeusercontent.com'
export const ASSISTANT_URL = 'https://claude.ai/artifact/7ySuRbwcD8zZ4TvD3zwCDB'
type Waiter = { resolve: (v: { text?: string; value?: unknown }) => void; reject: (e: Error) => void }
let link: { win: Window; origin: string } | null = null
const waiters = new Map<string, Waiter>()
const subs = new Set<() => void>()

export const claudeLinked = () => !!link && !link.win.closed
/** This tab was opened by the assistant page. Such a tab can't open claude.ai itself (the browser blocks it). */
export const openedByAssistant = () => window.name === 'life-quest-linked'
export const onLinkChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
/** What the Claude chat page may ask of this tab: today's context (to-dos, trackers) and changes to show as cards. */
let handlers: { context: () => unknown; changes: (reply: unknown, changes: unknown) => number } | null = null
export const setLinkHandlers = (h: typeof handlers) => { handlers = h }

addEventListener('message', e => {
  const d = e.data || {}
  if (e.origin !== ASSISTANT_ORIGIN || !e.source) return
  if (d.format === 'lq-claude-ready') {
    link = { win: e.source as Window, origin: e.origin }
    try { (e.source as Window).postMessage({ format: 'lq-ack' }, e.origin) } catch { /* closed */ }
    subs.forEach(f => f())
    return
  }
  const answer = (msg: object) => { try { (e.source as Window).postMessage(msg, e.origin) } catch { /* closed */ } }
  if (d.format === 'lq-context' && handlers) { answer({ format: 'lq-context-data', requestId: d.requestId, context: handlers.context() }); return }
  if (d.format === 'lq-changes' && handlers) { answer({ format: 'lq-changes-ok', requestId: d.requestId, shown: handlers.changes(d.reply, d.changes) }); return }
  const w = typeof d.requestId === 'string' ? waiters.get(d.requestId) : undefined
  if (!w || d.format !== 'lq-answer') return
  waiters.delete(d.requestId)
  if (d.error) w.reject(new Error(String(d.error)))
  else w.resolve({ text: typeof d.text === 'string' ? d.text : undefined, value: d.value })
})

/** Says hello to the page that opened Life Quest; only the assistant page answers. Carries none of your data. */
export function helloClaude() {
  try { window.opener?.postMessage({ format: 'lq-hello' }, ASSISTANT_ORIGIN) } catch { /* no opener */ }
}
helloClaude()

/** Asks Claude through the linked assistant tab. json: the answer is parsed as JSON. */
export function askClaude(prompt: string, opts: { json?: boolean; label?: string } = {}): Promise<{ text?: string; value?: unknown }> {
  if (!link || link.win.closed) return Promise.reject(new Error('Claude is not linked. Open Life Quest from the Life Quest assistant page, and keep that tab open.'))
  const requestId = Math.random().toString(36).slice(2)
  return new Promise((resolve, reject) => {
    waiters.set(requestId, { resolve, reject })
    link!.win.postMessage({ format: 'lq-ask', requestId, prompt, json: !!opts.json, label: opts.label }, link!.origin)
  })
}
