// The chat panel: type what you did in plain words, Claude lines up the changes, and each one saves only when you press Apply.
// Docked on the right on a wide screen, a full-screen sheet on a phone; folds to a small button.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { isDemo } from './demo'
import { ASSISTANT_URL, askClaude, claudeLinked, onLinkChange, openedByAssistant, setLinkHandlers } from './claudeLink'
import { applyChange, buildContext, buildPrompt, cleanChanges, describe, type Change } from './chatChanges'
import { lifeSnapshot, useLife } from './store'
import type { Life } from './data'

type Card = { c: Change; state: 'open' | 'applied' | 'skipped' }
type Msg = { id: string; who: 'me' | 'claude'; text: string; at: string; cards?: Card[]; error?: boolean; via?: string }
const KEY = () => `life-quest-chat-v1${isDemo() ? '-demo' : ''}`
const load = (): Msg[] => { try { const v = JSON.parse(localStorage.getItem(KEY()) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
// The chat lives in a small store so a message from the Claude chat page (by link or by the linked tab) can land in it.
let chat: Msg[] = load()
let openState = (() => { try { const v = localStorage.getItem('life-quest-chat-open'); return v ? v === '1' : typeof matchMedia === 'function' && matchMedia('(min-width: 901px)').matches } catch { return false } })()
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
function putChat(f: (m: Msg[]) => Msg[]) { chat = f(chat); try { localStorage.setItem(KEY(), JSON.stringify(chat.slice(-80))) } catch { /* full */ } emit() }
function setOpen(v: boolean) { openState = v; try { localStorage.setItem('life-quest-chat-open', v ? '1' : '0') } catch { /* ignore */ } emit() }

/** Changes sent from the Claude chat page: they show as cards in this chat, and nothing saves until you press Apply. */
export function receiveChanges(life: Life, reply: unknown, changes: unknown, via: string) {
  const cards = cleanChanges(life, changes).map(c => ({ c, state: 'open' as const }))
  const n = Array.isArray(changes) ? changes.length : 0
  const text = (typeof reply === 'string' && reply.trim() ? reply.trim().slice(0, 1500) : 'From your Claude chat.') + (n > cards.length ? ` (${n - cards.length} of the suggested changes didn't match anything here, so I left them out.)` : '')
  putChat(m => [...m, { id: uid(), who: 'claude', text, at: new Date().toISOString(), cards, via }])
  setOpen(true)
  return cards.length
}

const current = (): Life => JSON.parse(lifeSnapshot())
setLinkHandlers({ context: () => buildContext(current()), changes: (reply, changes) => receiveChanges(current(), reply, changes, 'linked') })

export function Assistant() {
  const life = useLife()
  const linked = useSyncExternalStore(onLinkChange, claudeLinked)
  const open = useSyncExternalStore(subscribe, () => openState)
  const msgs = useSyncExternalStore(subscribe, () => chat)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const logRef = useRef<HTMLDivElement>(null)
  const put = putChat
  useEffect(() => { document.body.classList.toggle('chat-open', open) }, [open])
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight }, [msgs, busy, open])

  async function send(e?: React.FormEvent) {
    e?.preventDefault()
    const q = text.trim()
    if (!q || busy) return
    const history = msgs.map(m => ({ who: m.who, text: m.text }))
    put(m => [...m, { id: uid(), who: 'me', text: q, at: new Date().toISOString() }])
    setText(''); setBusy(true)
    try {
      const { value } = await askClaude(buildPrompt(life, history, q), { json: true, label: q.slice(0, 80) })
      const v = (value ?? {}) as { reply?: unknown; changes?: unknown }
      const cards = cleanChanges(life, v.changes).map(c => ({ c, state: 'open' as const }))
      const reply = typeof v.reply === 'string' && v.reply.trim() ? v.reply.trim().slice(0, 1500) : cards.length ? 'Here is what I would change.' : 'Nothing to change from that.'
      put(m => [...m, { id: uid(), who: 'claude', text: reply, at: new Date().toISOString(), cards }])
    } catch (err) {
      put(m => [...m, { id: uid(), who: 'claude', text: (err as Error).message, at: new Date().toISOString(), error: true }])
    } finally { setBusy(false) }
  }

  const act = (mid: string, i: number, apply: boolean) => {
    const m = msgs.find(x => x.id === mid); const card = m?.cards?.[i]
    if (!card || card.state !== 'open') return
    if (apply) applyChange(life, card.c)
    put(all => all.map(x => x.id !== mid ? x : { ...x, cards: x.cards!.map((c, j) => j === i ? { ...c, state: apply ? 'applied' : 'skipped' } : c) }))
  }
  const copyLink = () => navigator.clipboard?.writeText(ASSISTANT_URL).then(() => setCopied(true), () => {})

  if (!open) return <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open the chat">✦ Chat</button>
  return (
    <aside className="chat" aria-label="Chat with Claude">
      <header className="chat-h">
        <b>✦ Chat</b>
        <span className={`chat-st ${linked ? 'on' : ''}`}>{linked ? 'Claude linked' : 'Not linked'}</span>
        {msgs.length > 0 && <button className="b g sm" onClick={() => { if (confirm('Clear this chat? Changes you applied stay.')) put(() => []) }}>Clear</button>}
        <button className="b g sm" aria-label="Fold the chat" onClick={() => setOpen(false)}>›</button>
      </header>
      {!linked && <div className="chat-link small">
        {openedByAssistant()
          ? <>The Life Quest chat tab in Claude was closed or reloaded. Open it again and press <b>Open Life Quest</b> there. <button className="b g sm" onClick={copyLink}>{copied ? 'Link copied' : 'Copy chat link'}</button></>
          : <><a className="b sm" href={ASSISTANT_URL} target="_blank" rel="noopener noreferrer">Connect Claude</a><span>Opens the Life Quest chat in Claude, which also works in the Claude app on your phone. Type your update there and press <b>Send to Life Quest</b>: the changes land here as cards to Apply.</span></>}
      </div>}
      <div className="chat-log" ref={logRef}>
        {!msgs.length && <p className="small chat-hint">Tell me what you did, like "skipped gym today, only did 20 min cardio" or "EPAM interview done, waiting for the result". I'll line up the changes; each one saves only when you press Apply.</p>}
        {msgs.map(m => (
          <div key={m.id} className={`msg ${m.who} ${m.error ? 'err' : ''}`}>
            <p>{m.text}</p>
            {m.cards?.map((card, i) => (
              <div key={i} className={`chg ${card.state}`}>
                <span>{describe(life, card.c)}</span>
                {card.state === 'open'
                  ? <span className="chg-b"><button className="b sm" onClick={() => act(m.id, i, true)}>Apply</button><button className="b g sm" onClick={() => act(m.id, i, false)}>Skip</button></span>
                  : <span className="small">{card.state === 'applied' ? 'Applied' : 'Skipped'}</span>}
              </div>))}
            {(m.cards?.filter(c => c.state === 'open').length ?? 0) > 1 && <button className="b g sm chg-all" onClick={() => m.cards!.forEach((c, i) => c.state === 'open' && act(m.id, i, true))}>Apply all</button>}
          </div>))}
        {busy && <div className="msg claude"><p className="small">Thinking…</p></div>}
      </div>
      <form className="chat-in" onSubmit={send}>
        <label className="sr" htmlFor="chat-q">Message</label>
        <textarea id="chat-q" rows={2} value={text} placeholder={linked ? 'What did you do?' : 'Link Claude first (see above)'} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} maxLength={2000} />
        <button className="b" disabled={busy || !text.trim() || !linked}>Send</button>
      </form>
    </aside>
  )
}
