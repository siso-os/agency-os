// uihub: arc:chat-thread
// One conversation (an order's comments, a word with the agent, a thread with a supplier), rebuilt on the --sys roles
// from Arc's chat thread (uiarc.dev, MIT; the copy in siso-ui-hub app/src/arc/chat-thread): messages grouped by sender
// within five minutes, a line for each day (Hôm nay, Hôm qua, dd/mm/yyyy in Vietnam), who is typing, and a composer
// where Enter sends and Shift+Enter breaks the line. Enter never sends while a Vietnamese input method is still
// composing a word (Telex, VNI). A message that did not go says so and offers Gửi lại. New messages slide in from their
// own side; under reduced motion they appear. Rooms, mentions and history live in the chat block (/b/chat); this is
// the thread alone. Not a port: Arc's copy carries reactions, receipts and attachments the kit does not need yet.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { getLocale, intlLocale } from '../i18n/i18n.ts'
import { zoneFormat } from '../region/region.ts'
import { ArrowDown, RotateCcw, SendHorizontal } from 'lucide-react'
import { formatVnDate, vnTodayKey } from '../format/format.ts'
import './chat-thread.css'

export interface ChatMessage {
  id: string
  author: string
  /** Written by the person looking at the screen (drawn on the right). */
  mine?: boolean
  text: string
  /** ISO time or a Date. */
  at: string | Date
  /** sending (faded), failed (says so, Gửi lại), sent (default). */
  status?: 'sending' | 'sent' | 'failed'
}

export interface ChatThreadProps {
  messages: ChatMessage[]
  /** Send a message; the composer clears at once. Omit for a read-only thread. */
  onSend?: (text: string) => void
  /** Try a failed message again. */
  onResend?: (message: ChatMessage) => void
  /** Names of people typing now. */
  typing?: string[]
  /** loading: the history is being read; error: it could not be (Thử lại calls onRetry). */
  state?: 'ready' | 'loading' | 'error'
  error?: { title: string; why?: string }
  onRetry?: () => void
  label?: string
  placeholder?: string
  emptyText?: string
  /** Why the composer is closed, such as "Chỉ CSKH trả lời khách". */
  readOnlyReason?: string
  className?: string
}

const GROUP_MS = 5 * 60_000
const VN_TIME = { format: (at: Date) => zoneFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit' }).format(at) }
const toDate = (at: string | Date) => (at instanceof Date ? at : new Date(at))

function dayWord(key: string, today: string): string {
  if (key === today) return kitT('date.today')
  const [y, m, d] = today.split('-').map(Number)
  const yesterday = vnTodayKey(new Date(Date.UTC(y!, m! - 1, d! - 1, 5)))
  if (key === yesterday) return kitT('date.yesterday')
  const [ky, km, kd] = key.split('-').map(Number)
  return formatVnDate(new Date(ky!, km! - 1, kd!))
}

type Group = { key: string; day?: string; author: string; mine: boolean; items: ChatMessage[] }

/** Days, then runs of one sender within five minutes. */
export function groupMessages(messages: ChatMessage[], today = vnTodayKey()): Group[] {
  const out: Group[] = []
  let lastDay = ''
  for (const message of messages) {
    const at = toDate(message.at)
    const day = vnTodayKey(at)
    const prev = out[out.length - 1]
    const prevAt = prev ? toDate(prev.items[prev.items.length - 1]!.at).getTime() : 0
    if (prev && day === lastDay && prev.author === message.author && at.getTime() - prevAt <= GROUP_MS) {
      prev.items.push(message)
      continue
    }
    out.push({ key: message.id, day: day !== lastDay ? dayWord(day, today) : undefined, author: message.author, mine: Boolean(message.mine), items: [message] })
    lastDay = day
  }
  return out
}

export function ChatThread({
  messages, onSend, onResend, typing = [], state = 'ready', error, onRetry, label = kitT('chat.label'),
  placeholder = kitT('chat.placeholder'), emptyText = kitT('chat.empty'), readOnlyReason, className,
}: ChatThreadProps) {
  const t = useKitT()
  const [draft, setDraft] = useState('')
  const [below, setBelow] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const nearBottom = useRef(true)
  const groups = useMemo(() => groupMessages(messages), [messages, t])

  // Stay at the newest message unless the reader scrolled up; then say there is more below.
  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    if (nearBottom.current) node.scrollTop = node.scrollHeight
    else setBelow(true)
  }, [messages.length, typing.length])

  // The composer grows with its text, up to five lines.
  useEffect(() => {
    const node = input.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`
  }, [draft])

  const onScroll = () => {
    const node = scroller.current
    if (!node) return
    nearBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48
    if (nearBottom.current) setBelow(false)
  }
  const toBottom = () => {
    const node = scroller.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setBelow(false)
  }
  const send = () => {
    const text = draft.trim()
    if (!text || !onSend) return
    onSend(text)
    setDraft('')
    nearBottom.current = true
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    send()
  }

  let body: ReactNode
  if (state === 'loading') {
    body = (
      <div className="ct-skeleton" aria-busy="true" aria-label={t('chat.loading')}>
        <span /><span data-mine="" /><span />
      </div>
    )
  } else if (state === 'error') {
    body = (
      <p className="ct-line" role="alert">
        <span><strong>{error?.title ?? t('chat.error')}</strong>{error?.why ? ` · ${error.why}` : ''}</span>
        {onRetry ? <button type="button" className="ct-link" onClick={onRetry}><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />{t('table.retry')}</button> : null}
      </p>
    )
  } else if (!messages.length) {
    body = <p className="ct-line">{emptyText}</p>
  } else {
    body = groups.map((group) => (
      <div key={group.key} className="ct-group-wrap">
        {group.day ? <p className="ct-day"><span>{group.day}</span></p> : null}
        <div className="ct-group" data-mine={group.mine || undefined}>
          {!group.mine ? <p className="ct-author">{group.author}</p> : null}
          {group.items.map((message, index) => (
            <div key={message.id} className="ct-msg" data-status={message.status ?? 'sent'}>
              <p className="ct-bubble">{message.text}</p>
              {message.status === 'failed' ? (
                <p className="ct-failed">
                  {t('chat.failed')}
                  {onResend ? <button type="button" className="ct-link" onClick={() => onResend(message)}><RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />{t('chat.resend')}</button> : null}
                </p>
              ) : index === group.items.length - 1 ? (
                <p className="ct-time">{message.status === 'sending' ? t('chat.sending') : VN_TIME.format(toDate(message.at))}</p>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    ))
  }

  return (
    <section className={['ct', className].filter(Boolean).join(' ')} aria-label={label}>
      <div ref={scroller} className="ct-scroll" onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions">
        {body}
        {typing.length && state === 'ready' ? (
          <p className="ct-typing"><span className="ct-dots" aria-hidden="true"><i /><i /><i /></span>{t('chat.typing', { names: typing.join(', ') })}</p>
        ) : null}
      </div>
      {below ? (
        <button type="button" className="ct-below" onClick={toBottom}><ArrowDown size={14} strokeWidth={1.75} aria-hidden="true" />{t('chat.new')}</button>
      ) : null}
      {onSend ? (
        <div className="ct-compose">
          <textarea
            ref={input}
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            disabled={state !== 'ready'}
          />
          <button type="button" className="ct-send" onClick={send} disabled={!draft.trim() || state !== 'ready'} aria-label={t('chat.send')}>
            <SendHorizontal size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : readOnlyReason ? <p className="ct-readonly">{readOnlyReason}</p> : null}
    </section>
  )
}
