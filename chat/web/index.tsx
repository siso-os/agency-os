// uihub: siso:chat-rooms
// /b/chat, "Trò chuyện" (Chat): the rooms list beside one room (on a phone: the list, then the room full width), drawn
// from /api/b/chat/* only. Rooms are grouped by category; "Nhắc đến tôi" (mentions) and search views, a thread panel,
// bot notices as quiet lines, @mention highlight and picker. Messages stream from /api/b/chat/stream; history
// scrolls back a page at a time. Built on the host's kit, which the host passes in as
// `kit` (a block never imports the host's UI by path). Every state says what it is: loading, empty, error, signed out,
// live lost. Where the layout came from: PROVENANCE.md.
import { initials } from './initials'
import { createPortal } from 'react-dom'
import { useReportUnread, useToolNavSlot } from '@siso-blocks/host/web'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeft, AtSign, Bell, Bot as BotIcon, CornerUpLeft, Hash, Lock, MessageSquare, MessagesSquare, Paperclip, Plus, RefreshCw, Search, SendHorizontal, SmilePlus, Trash2, WifiOff, X } from 'lucide-react'
import { getLocale, useT } from '@siso-blocks/ui'
import { ChatFile } from './File'
import { MessageBody } from './markdown'
import { pastedImage } from './paste'
import { chatT, messages, numberLocale } from './i18n'
import { useAgain } from './use-again.ts'
import { call, del, post, type Bot, type Identity, type Message, type Page, type Person, type Result, type RoomCategory, type RoomRow, type SearchResult, type Thread } from './api'

type Comp<P = Record<string, unknown>> = ComponentType<P & { className?: string; children?: ReactNode }>
/** The host's kit parts this screen uses (a host on @siso-blocks/ui passes its parts). */
export type ChatKit = {
  Button: Comp<{ variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link'; size?: 'default' | 'sm' | 'xs' | 'lg' | 'icon' | 'icon-sm' | 'icon-xs'; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit'; title?: string; 'aria-label'?: string }>
  Textarea: ComponentType<React.TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: React.Ref<HTMLTextAreaElement> }>
  Skeleton: Comp
  Empty: Comp
  EmptyHeader: Comp
  EmptyMedia: Comp<{ variant?: 'default' | 'icon' }>
  /** A heading (the kit's is an h2); `as="h1"` when the empty state is the whole page. */
  EmptyTitle: Comp<{ as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'div' }>
  EmptyDescription: Comp
}

/** How long the page waits before asking the chat server again while it is away. */
export const CHAT_RETRY_MS = 15_000
const QUICK = ['👍', '❤️', '😂', '✅', '👀', '🙏']
const GROUP_SECONDS = 5 * 60
type Load<T> = { kind: 'loading' } | Result<T>
type Pending = { tempId: string; text: string; reply_to: string | null; failed?: string }
type Live = 'connecting' | 'live' | 'lost'

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(getLocale() === 'en' ? 'en-GB' : 'vi-VN', { hour: '2-digit', minute: '2-digit' })
function dayLabel(iso: string): string {
  const d = new Date(iso), today = new Date()
  const key = (x: Date) => x.toDateString()
  if (key(d) === key(today)) return chatT('today')
  const y = new Date(today); y.setDate(today.getDate() - 1)
  if (key(d) === key(y)) return chatT('yesterday')
  return d.toLocaleDateString(getLocale() === 'en' ? 'en-GB' : 'vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })
}
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
/** Views that are not a room: slugs never start with "@". */
const MENTIONS = '@nhac'
const SEARCH = '@tim'
const CATEGORY_ORDER: RoomCategory[] = ['general', 'store', 'team', 'automated']
const CATEGORY_LABEL = { general: 'general', store: 'stores', team: 'teams', automated: 'automated' } as const
/** The room in the address bar. Links written before 0.3 used ?phong= and ?luong=; they still open. */
const ROOM_PARAMS = ['room', 'phong'] as const
const THREAD_PARAMS = ['thread', 'luong'] as const
function readParam(names: readonly string[]): string | null {
  const q = new URLSearchParams(window.location.search)
  for (const n of names) { const v = q.get(n); if (v) return v }
  return null
}
function writeParam(url: URL, names: readonly string[], value: string | null | undefined) {
  for (const n of names) url.searchParams.delete(n)
  if (value) url.searchParams.set(names[0]!, value)
}

/** A link in message text the host draws as a short named link, e.g. { pattern: /\/approvals\/[0-9a-f-]{36}/, label: 'Open request' }.
 *  The pattern must have no capture groups. Base draws none. */
export type ChatLink = { pattern: RegExp; label: string }
const NO_LINKS: readonly ChatLink[] = []
const LinksContext = createContext<readonly ChatLink[]>(NO_LINKS)
const mentionsMe = (m: Message, me: Identity) => Boolean(m.mentions?.includes(me.pubkey))

/** Message text with @username drawn as a chip (stronger when it names me). */
function RichText({ text, me, files = true }: { text: string; me: Identity; files?: boolean }) {
  const named = useContext(LinksContext)
  const fileParts = text.split(/(\[[^\]\n]{1,255}\]\(\/api\/b\/chat\/attachments\/[0-9a-f-]{36}\)|\/api\/b\/chat\/attachments\/[0-9a-f-]{36})/gi)
  if (files && fileParts.length > 1) return <>{fileParts.map((part, i) => {
    const file = /^(?:\[([^\]\n]+)\]\()?\/api\/b\/chat\/attachments\/([0-9a-f-]{36})\)?$/i.exec(part)
    return file ? <ChatFile key={i} id={file[2]!} name={file[1]} /> : <RichText key={i} text={part} me={me} />
  })}</>
  const links = named.length ? text.split(new RegExp(`(${named.map((l) => `(?:${l.pattern.source})`).join('|')})`, 'gi')) : [text]
  if (links.length > 1) return <>{links.map((part, i) => i % 2
    ? <a key={i} href={part} className="text-action-ink underline">{named.find((l) => new RegExp(`^(?:${l.pattern.source})$`, 'i').test(part))?.label ?? part}</a>
    : <RichText key={i} text={part} me={me} files={false} />)}</>
  const parts = text.split(/(@[a-z0-9][a-z0-9._-]{0,63})/gi)
  return <>{parts.map((p, i) => (i % 2 === 1
    ? <span key={i} className={`rounded-sm px-0.5 font-medium ${p.slice(1).toLowerCase() === me.username.toLowerCase() ? 'bg-warn-tint text-foreground' : 'bg-action-tint text-action-ink'}`}>{p}</span>
    : p))}</>
}

function useRoomFromUrl(): [string | null, (slug: string | null, thread?: string | null) => void] {
  const read = () => readParam(ROOM_PARAMS)
  const [slug, setSlug] = useState<string | null>(read)
  useEffect(() => {
    const on = () => setSlug(read())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const set = useCallback((next: string | null, thread?: string | null) => {
    const url = new URL(window.location.href)
    writeParam(url, ROOM_PARAMS, next)
    // ?thread=<message id> opens that message's thread panel in the room.
    writeParam(url, THREAD_PARAMS, thread)
    window.history.pushState(null, '', url)
    setSlug(next)
  }, [])
  return [slug, set]
}

/** The space a host keeps below the screen: its kit shell's sheet (its bottom margin, and on a phone the dock's room),
 *  else the frame's 8 px on a laptop. */
function roomBelow(el: HTMLElement): number {
  const sheet = el.closest('.k-sheet')
  if (!sheet) return window.innerWidth >= 768 ? 8 : 0
  const s = getComputedStyle(sheet)
  return (Number.parseFloat(s.marginBottom) || 0) + (Number.parseFloat(s.paddingBottom) || 0)
}

/** The height left below this element in the viewport (the host's header sits above). */
function useFill<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [h, setH] = useState<number | null>(null)
  useLayoutEffect(() => {
    const measure = () => { if (ref.current) setH(Math.max(320, window.innerHeight - ref.current.getBoundingClientRect().top - roomBelow(ref.current))) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return [ref, h] as const
}

export type ChatLiveTransport = (receive: (type: string, data: string) => void, disconnected: () => void) => () => void

/** signInPath: the host's sign-in page; it gets ?next=<this page> and comes back here signed in.
 *  links: message-text links to draw as named links (none by default).
 *  liveTransport: the host's subscription, when supplied instead of the block's EventSource. */
export function ChatBlockPage({ kit, signInPath = '/login', links = NO_LINKS, liveTransport }: { kit: ChatKit; signInPath?: string; links?: readonly ChatLink[]; liveTransport?: ChatLiveTransport }) {
  useT(messages)
  const { Button, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, Skeleton } = kit
  const [me, setMe] = useState<Load<Identity>>({ kind: 'loading' })
  const toolNavSlot = useToolNavSlot(me.kind === 'loading' || me.kind === 'ok')
  const [creatingRoom, setCreatingRoom] = useState(false)
  const [roomSlug, setRoomSlug] = useState('')
  const [roomCategory, setRoomCategory] = useState<RoomCategory>('general')
  const [createError, setCreateError] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [rooms, setRooms] = useState<Load<{ rooms: RoomRow[] }>>({ kind: 'loading' })
  const [slug, setSlug] = useRoomFromUrl()
  const [live, setLive] = useState<Live>('connecting')
  const [incoming, setIncoming] = useState<{ type: string; data: any; seq: number } | null>(null)
  const [fillRef, height] = useFill<HTMLDivElement>()

  const [bots, setBots] = useState<Bot[]>([])
  const loadRooms = useCallback(async () => setRooms(await call<{ rooms: RoomRow[] }>('/rooms')), [])
  const start = useCallback(async () => {
    const id = await call<Identity>('/bridge/identity')
    setMe(id)
    if (id.kind === 'ok') {
      if (!readParam(ROOM_PARAMS)) setSlug(id.data.last_room ?? 'general')
      await loadRooms()
      // Which bot posts where (labels only: a server without GET /bots just shows none).
      const b = await call<{ bots: Bot[] }>('/bots')
      if (b.kind === 'ok') setBots(b.data.bots)
    } else setRooms(id)
  }, [loadRooms, setSlug])
  // The chat server is away (a restart: the answer was 502 or 504, or none): the page says so and asks again by itself
  // every CHAT_RETRY_MS until it is back, so nobody has to reload.
  useAgain(start, me.kind === 'offline', me, CHAT_RETRY_MS)

  // One live stream for the page; the browser reconnects it (Last-Event-ID) when the server ends it or the relay drops.
  useEffect(() => {
    if (me.kind !== 'ok') return
    let seq = 0
    const receive = (type: string, data: string) => {
      if (type === 'live') setLive('live')
      if (type === 'relay') setLive('lost')
      if (type === 'message' || type === 'reaction' || type === 'deleted') setIncoming({ type, data: JSON.parse(data), seq: ++seq })
    }
    const disconnected = () => setLive('lost')
    if (liveTransport) return liveTransport(receive, disconnected)
    const es = new EventSource('/api/b/chat/stream', { withCredentials: true })
    for (const type of ['live', 'relay', 'message', 'reaction', 'deleted']) {
      es.addEventListener(type, (event) => receive(type, (event as MessageEvent<string>).data))
    }
    es.onerror = disconnected
    return () => es.close()
  }, [me.kind, liveTransport])

  // Unread counts for rooms not on screen.
  useEffect(() => {
    if (!incoming || incoming.type !== 'message') return
    const m = incoming.data as Message
    if (m.room === slug || m.notice || (me.kind === 'ok' && m.author.pubkey === me.data.pubkey)) return
    const named = me.kind === 'ok' && mentionsMe(m, me.data)
    setRooms((r) => (r.kind === 'ok' ? { kind: 'ok', data: { rooms: r.data.rooms.map((x) => (x.slug === m.room ? { ...x, unread: x.unread + 1, mentions: (x.mentions ?? 0) + (named ? 1 : 0) } : x)) } } : r))
  }, [incoming, slug, me])

  const roomList = rooms.kind === 'ok' ? rooms.data.rooms : []
  const current = roomList.find((r) => r.slug === slug) ?? null
  const clearUnread = useCallback((s: string) => {
    setRooms((r) => (r.kind === 'ok' ? { kind: 'ok', data: { rooms: r.data.rooms.map((x) => (x.slug === s ? { ...x, unread: 0, mentions: 0 } : x)) } } : r))
  }, [])
  const groups = useMemo(() => {
    const by = new Map<RoomCategory, RoomRow[]>()
    for (const r of roomList) { const c = r.category ?? 'general'; by.set(c, [...(by.get(c) ?? []), r]) }
    return CATEGORY_ORDER.filter((c) => by.has(c)).map((c) => ({ category: c, rooms: by.get(c)! }))
  }, [roomList])
  const mentionTotal = roomList.reduce((n, r) => n + (r.mentions ?? 0), 0)
  useReportUnread('chat', roomList.reduce((n, r) => n + r.unread, 0), mentionTotal)
  const openFrom = useCallback((m: Message) => setSlug(m.room, m.reply_to ?? m.id), [setSlug])

  // Signed out (the page opened straight): on to the host's sign-in page with ?next=<this page>, which comes back here
  // signed in. The link below stays as the way on.
  const signIn = `${signInPath}?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`
  useEffect(() => {
    if (me.kind === 'signedOut') window.location.replace(signIn)
  }, [me.kind, signIn])
  if (me.kind === 'signedOut' || me.kind === 'offline' || me.kind === 'error') {
    return (
      <div ref={fillRef} style={height ? { height } : undefined} className="flex items-center justify-center p-4">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">{me.kind === 'offline' ? <WifiOff /> : <MessagesSquare />}</EmptyMedia>
            {/* The block's own h1, not the host kit's EmptyTitle: a host kit whose EmptyTitle is a div, or drops `as`, left
                the page with no heading (a partner's /chat, /b/chat and /m/chat, 15 Nov). Drawn as the kit's title is. */}
            <h1 data-slot="empty-title" className="cn-font-heading m-0 text-sm font-medium tracking-tight">{me.kind === 'signedOut' ? chatT('notSignedIn') : me.kind === 'offline' ? chatT('restarting') : chatT('notReady')}</h1>
            <EmptyDescription>{me.kind === 'offline' ? chatT('restartingWhy') : me.message}</EmptyDescription>
          </EmptyHeader>
          {me.kind === 'signedOut' ? <a className="text-sm font-medium text-action-ink underline-offset-4 hover:underline" href={signIn}>{chatT('signIn')}</a>
            : <Button variant="outline" className="max-sm:h-11" onClick={() => (me.kind === 'offline' ? void start() : window.location.reload())}><RefreshCw /> {chatT('retry')}</Button>}
        </Empty>
      </div>
    )
  }

  const roomNavigation = (
      <aside className={toolNavSlot ? 'flex min-h-0 w-full flex-1 flex-col' : `${slug ? 'hidden md:flex' : 'flex'} w-full shrink-0 flex-col border-border md:w-60 md:border-r`} aria-label={chatT('rooms')} data-chat-room-list="">
        <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-2 px-4">
          <h1 className="m-0 font-sans text-sm font-semibold">{chatT('chat')}</h1>
          {me.kind === 'ok' && me.data.can_manage && <Button variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label={chatT('createRoom')} onClick={() => setCreatingRoom((open) => !open)}><Plus aria-hidden="true" /></Button>}
          {live === 'lost' ? <span className="flex w-full items-center gap-1 pb-2 text-xs text-warn" title={chatT('liveLost')}><WifiOff className="size-3.5" /> {chatT('reconnecting')}</span> : null}
        </div>
        {creatingRoom && me.kind === 'ok' && me.data.can_manage && <form className="grid gap-2 border-b border-border px-4 pb-3 text-sm" onSubmit={async (event) => {
          event.preventDefault()
          setCreateBusy(true); setCreateError('')
          const result = await post<{ slug: string }>('/rooms', { slug: roomSlug, category: roomCategory })
          setCreateBusy(false)
          if (result.kind !== 'ok') { setCreateError(result.message); return }
          await loadRooms(); setSlug(result.data.slug); setCreatingRoom(false); setRoomSlug('')
        }}>
          <label>{chatT('roomCode')}<input value={roomSlug} required maxLength={40} pattern="[a-z0-9][a-z0-9-]{0,39}" onChange={(event) => setRoomSlug(event.target.value)}
            className="mt-1 h-11 w-full rounded-md border border-input bg-background px-2 focus-visible:outline-2 focus-visible:outline-ring" /></label>
          <label>{chatT('category')}<select value={roomCategory} onChange={(event) => setRoomCategory(event.target.value as RoomCategory)} className="mt-1 h-11 w-full rounded-md border border-input bg-background px-2">
            {CATEGORY_ORDER.map((category) => <option key={category} value={category}>{chatT(CATEGORY_LABEL[category])}</option>)}
          </select></label>
          <p className="m-0 text-xs text-muted-foreground">{chatT('roomOpenToAll')}</p>
          {createError && <p className="m-0 text-crit" role="alert">{createError}</p>}
          <div className="flex gap-2"><Button type="submit" size="sm" disabled={createBusy}>{chatT('createRoom')}</Button><Button variant="ghost" size="sm" onClick={() => setCreatingRoom(false)}>{chatT('close')}</Button></div>
        </form>}
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {rooms.kind === 'loading' || me.kind === 'loading'
            ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="mx-2 my-2 h-7" />)
            : rooms.kind !== 'ok'
              ? <p className="px-2 text-sm text-crit md:hidden">{rooms.message} <button type="button" className="font-medium underline" onClick={() => void loadRooms()}>{chatT('retry')}</button></p>
              : roomList.length === 0
                ? <p className="px-2 text-sm text-muted-foreground">{chatT('noRooms')}</p>
                : <>
                  <div className="mb-2 grid gap-0.5">
                    <NavItem current={slug === MENTIONS} onClick={() => setSlug(MENTIONS)} icon={<AtSign className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                      label={chatT('mentions')} badge={mentionTotal} strong={mentionTotal > 0} />
                    <NavItem current={slug === SEARCH} onClick={() => setSlug(SEARCH)} icon={<Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />} label={chatT('search')} />
                  </div>
                  {groups.map((g) => (
                    <div key={g.category} className="mb-2" role="group" aria-label={chatT(CATEGORY_LABEL[g.category])}>
                      <p className="m-0 px-2 pb-0.5 pt-1.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">{chatT(CATEGORY_LABEL[g.category])}</p>
                      {g.rooms.map((r) => (
                        <NavItem key={r.slug} current={r.slug === slug} onClick={() => setSlug(r.slug)} title={r.about}
                          icon={r.open_to ? <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label={chatT('restrictedRoom')} /> : <Hash className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                          label={r.name} strong={r.unread > 0} badge={r.unread} mention={(r.mentions ?? 0) > 0} />
                      ))}
                    </div>
                  ))}
                </>}
        </nav>
      </aside>
  )

  return (
    <LinksContext.Provider value={links}>
    <div ref={fillRef} style={height ? { height } : undefined} className="flex min-h-0 w-full" data-chat-root="">
      {toolNavSlot ? createPortal(roomNavigation, toolNavSlot) : roomNavigation}

      <section className={`${slug ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`} aria-label={current ? chatT('roomNamed', { name: current.name }) : chatT('room')}>
        {rooms.kind !== 'ok' && rooms.kind !== 'loading' ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><WifiOff /></EmptyMedia>
                <EmptyTitle>{chatT('roomsFailed')}</EmptyTitle>
                <EmptyDescription>{rooms.message}</EmptyDescription>
              </EmptyHeader>
              <Button variant="outline" onClick={() => void loadRooms()}><RefreshCw /> {chatT('retry')}</Button>
            </Empty>
          </div>
        ) : me.kind !== 'ok' || rooms.kind !== 'ok' ? (
          <div className="grid gap-3 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : slug === MENTIONS ? (
          <MentionsView kit={kit} me={me.data} onBack={() => setSlug(null)} onOpen={openFrom} incoming={incoming} />
        ) : slug === SEARCH ? (
          <SearchView kit={kit} me={me.data} rooms={roomList} onBack={() => setSlug(null)} onOpen={openFrom} />
        ) : !current ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><MessagesSquare /></EmptyMedia>
                <EmptyTitle>{slug ? chatT('noSuchRoom', { slug }) : chatT('choose')}</EmptyTitle>
                <EmptyDescription>{slug ? chatT('noSuchRoomAbout') : chatT('chooseAbout')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          <Room key={current.slug} kit={kit} room={current} me={me.data} live={live} incoming={incoming}
            bots={bots.filter((b) => b.rooms.includes(current.slug))}
            onBack={() => setSlug(null)} onRead={() => clearUnread(current.slug)} />
        )}
      </section>
    </div>
    </LinksContext.Provider>
  )
}

function Room({ kit, room, me, live, incoming, bots, onBack, onRead }: {
  kit: ChatKit; room: RoomRow; me: Identity; live: Live; incoming: { type: string; data: any; seq: number } | null
  bots: Bot[]; onBack: () => void; onRead: () => void
}) {
  const words = useT(messages)
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const { Button, Textarea, Skeleton, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } = kit
  const [page, setPage] = useState<Load<Page>>({ kind: 'loading' })
  const [msgs, setMsgs] = useState<Message[]>([]) // oldest first
  const [next, setNext] = useState<string | null>(null)
  const [older, setOlder] = useState<'idle' | 'loading' | string>('idle')
  const [pending, setPending] = useState<Pending[]>([])
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const input = useRef<HTMLTextAreaElement>(null)
  const P = `/rooms/${encodeURIComponent(room.slug)}`
  const [thread, setThreadState] = useState<string | null>(() => readParam(THREAD_PARAMS))
  const setThread = useCallback((id: string | null) => {
    const url = new URL(window.location.href)
    writeParam(url, THREAD_PARAMS, id)
    window.history.replaceState(null, '', url)
    setThreadState(id)
  }, [])
  const picker = useMentionPicker(draft, setDraft, input)

  // onRead is a new function every parent render; read it through a ref so loading never re-runs because of it.
  const onReadRef = useRef(onRead)
  onReadRef.current = onRead
  const markRead = useCallback(() => { void post(`${P}/read`); onReadRef.current() }, [P])
  const toBottom = () => requestAnimationFrame(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight })

  const load = useCallback(async () => {
    setPage({ kind: 'loading' })
    const r = await call<Page>(`${P}/messages?limit=50`)
    setPage(r)
    if (r.kind === 'ok') {
      setMsgs([...r.data.messages].reverse())
      setNext(r.data.next)
      toBottom()
      markRead()
    }
  }, [P, markRead])
  useEffect(() => { void load() }, [load])

  // Live events for this room.
  useEffect(() => {
    if (!incoming) return
    const d = incoming.data
    if (incoming.type === 'message' && d.room === room.slug) {
      const m = d as Message
      setMsgs((xs) => (xs.some((x) => x.id === m.id) ? xs
        : [...xs.map((x) => (m.reply_to && x.id === m.reply_to ? { ...x, reply_count: (x.reply_count ?? 0) + 1 } : x)), m]))
      if (atBottom.current || m.author.pubkey === me.pubkey) toBottom()
      if (document.visibilityState === 'visible') markRead()
    } else if (incoming.type === 'reaction' && d.room === room.slug) {
      setMsgs((xs) => xs.map((x) => {
        if (x.id !== d.message_id) return x
        const has = x.reactions.find((r) => r.emoji === d.emoji)
        const reactions = has ? x.reactions.map((r) => (r.emoji === d.emoji ? { ...r, count: r.count + 1, mine: r.mine || d.mine } : r)) : [...x.reactions, { emoji: d.emoji, count: 1, mine: d.mine }]
        return { ...x, reactions }
      }))
    } else if (incoming.type === 'deleted' && d.room === room.slug) {
      const ids: string[] = d.ids
      setMsgs((xs) => {
        const kept = xs.filter((x) => !ids.includes(x.id))
        // A withdrawn reaction names the reaction, not the message: re-read the newest page to get counts right.
        if (kept.length === xs.length) void call<Page>(`${P}/messages?limit=50`).then((r) => {
          if (r.kind === 'ok') { const fresh = new Map(r.data.messages.map((m) => [m.id, m])); setMsgs((ys) => ys.map((y) => fresh.get(y.id) ?? y)) }
        })
        return kept
      })
    }
  }, [incoming, room.slug, me.pubkey, P, markRead])

  const loadOlder = useCallback(async () => {
    if (!next || older === 'loading') return
    setOlder('loading')
    const el = scroller.current
    const before = el ? el.scrollHeight - el.scrollTop : 0
    const r = await call<Page>(`${P}/messages?limit=50&before=${encodeURIComponent(next)}`)
    if (r.kind !== 'ok') { setOlder(r.message); return }
    setMsgs((xs) => { const seen = new Set(xs.map((x) => x.id)); return [...[...r.data.messages].reverse().filter((m) => !seen.has(m.id)), ...xs] })
    setNext(r.data.next)
    setOlder('idle')
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - before })
  }, [next, older, P])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (el.scrollTop < 120) void loadOlder()
  }

  const send = async (text: string, reply: string | null, tempId = `t${Date.now()}${Math.random()}`) => {
    setPending((ps) => [...ps.filter((p) => p.tempId !== tempId), { tempId, text, reply_to: reply }])
    toBottom()
    const r = await post<Message>(`${P}/messages`, { text, reply_to: reply })
    if (r.kind === 'ok') {
      setPending((ps) => ps.filter((p) => p.tempId !== tempId))
      setMsgs((xs) => (xs.some((x) => x.id === r.data.id) ? xs
        : [...xs.map((x) => (reply && x.id === reply ? { ...x, reply_count: (x.reply_count ?? 0) + 1 } : x)), r.data]))
    } else {
      setPending((ps) => ps.map((p) => (p.tempId === tempId ? { ...p, failed: r.message } : p)))
    }
  }
  const submit = () => {
    const text = draft.trim()
    if (!text) return
    setDraft('')
    setReplyTo(null)
    void send(text, replyTo?.id ?? null)
    input.current?.focus()
  }
  // One file in, whether it was picked, pasted (Ctrl+V / Cmd+V) or dropped: reserve, upload, then post its link.
  const uploadFile = async (file: File) => {
    setUploading(true); setNotice(null)
    try {
      const reserved = await post<{ id: string; upload: { url: string; headers: Record<string, string> } | null }>(`${P}/attachments`, { file_name: file.name, size: file.size, type: file.type || 'application/octet-stream', idempotency_key: crypto.randomUUID() })
      if (reserved.kind !== 'ok') throw new Error(reserved.message)
      if (reserved.data.upload) {
        const sent = await fetch(reserved.data.upload.url, { method: 'PUT', headers: reserved.data.upload.headers, body: file })
        if (!sent.ok) throw new Error(words('fileError'))
        const done = await post(`/attachments/${reserved.data.id}/done`)
        if (done.kind !== 'ok') throw new Error(done.message)
      }
      await send(`[${file.name.replace(/[\[\]\n]/g, '_')}](/api/b/chat/attachments/${reserved.data.id})`, null)
    } catch (error) { setNotice((error as Error).message) }
    finally { setUploading(false) }
  }

  const toggle = async (m: Message, emoji: string) => {
    const mine = m.reactions.find((r) => r.emoji === emoji)?.mine
    const r = mine ? await del(`${P}/messages/${m.id}/reactions/${encodeURIComponent(emoji)}`) : await post(`${P}/messages/${m.id}/reactions`, { emoji })
    if (r.kind !== 'ok') { setNotice(r.message); return }
    if (mine) setMsgs((xs) => xs.map((x) => (x.id === m.id ? { ...x, reactions: x.reactions.map((y) => (y.emoji === emoji ? { ...y, count: y.count - 1, mine: false } : y)).filter((y) => y.count > 0) } : x)))
  }
  const remove = async (m: Message) => {
    const r = await del(`${P}/messages/${m.id}`)
    if (r.kind === 'ok') setMsgs((xs) => xs.filter((x) => x.id !== m.id))
    else setNotice(r.message)
  }

  const byId = useMemo(() => new Map(msgs.map((m) => [m.id, m])), [msgs])

  return (
    <div className="relative flex min-h-0 flex-1">
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
        <Button variant="ghost" size="icon-sm" className="min-h-11 min-w-11 md:hidden" onClick={onBack} aria-label={chatT('backToRooms')}><ArrowLeft /></Button>
        {room.open_to ? <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <Hash className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <h2 className="m-0 shrink-0 font-sans text-sm font-semibold">{room.name}</h2>
        <p className="m-0 min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {room.about}{room.open_to ? chatT('onlyFor', { roles: room.open_to.join(', ') }) : ''}
        </p>
        {bots.length ? (
          <span className="hidden shrink-0 items-center gap-1 lg:flex" aria-label={chatT('botsPostHere')}>
            {bots.map((b) => <span key={b.name} title={b.about} className="flex items-center gap-1 rounded-sm bg-sunken px-1.5 py-0.5 text-[0.7rem] text-muted-foreground"><BotIcon className="size-3" />{b.display_name}</span>)}
          </span>
        ) : null}
      </header>
      {live === 'lost' ? (
        <p className="m-0 flex shrink-0 items-center gap-2 border-b border-border bg-warn-tint px-4 py-1.5 text-xs text-foreground" role="status">
          <WifiOff className="size-3.5" /> {chatT('liveLostLong')}
        </p>
      ) : null}

      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2" aria-live="polite"
        data-room-state={page.kind === 'loading' ? 'loading' : page.kind !== 'ok' ? 'error' : msgs.length || pending.length ? 'ready' : 'empty'}>
        {page.kind === 'loading' ? (
          <div className="grid gap-4 px-4 py-2">{Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex gap-3"><Skeleton className="size-8 shrink-0 rounded-full" /><div className="grid flex-1 gap-1.5"><Skeleton className="h-3 w-32" /><Skeleton className="h-4 w-3/4" /></div></div>
          ))}</div>
        ) : page.kind !== 'ok' ? (
          <div className="flex h-full items-center justify-center p-4">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><WifiOff /></EmptyMedia>
                <EmptyTitle as="h3">{chatT('messagesFailed')}</EmptyTitle>
                <EmptyDescription>{page.message}</EmptyDescription>
              </EmptyHeader>
              <Button variant="outline" onClick={() => void load()}><RefreshCw /> {chatT('retry')}</Button>
            </Empty>
          </div>
        ) : msgs.length === 0 && pending.length === 0 ? (
          <div className="flex h-full items-center justify-center p-4">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><MessagesSquare /></EmptyMedia>
                <EmptyTitle as="h3">{chatT('roomEmpty', { room: room.name })}</EmptyTitle>
                <EmptyDescription>{chatT('roomEmptyAbout')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          <ol className="m-0 list-none p-0">
            {next ? (
              <li className="px-4 py-2 text-center text-xs text-muted-foreground">
                {older === 'loading' ? chatT('loadingOlder') : older !== 'idle'
                  ? <>{older} <button type="button" className="font-medium underline" onClick={() => { setOlder('idle'); void loadOlder() }}>{chatT('retry')}</button></>
                  : <button type="button" className="underline-offset-4 hover:underline" onClick={() => void loadOlder()}>{chatT('showOlder')}</button>}
              </li>
            ) : msgs.length ? <li className="px-4 py-3 text-center text-xs text-muted-foreground">{chatT('roomStart', { room: room.name })}</li> : null}
            {msgs.map((m, i) => {
              const prev = msgs[i - 1]
              const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at)
              const grouped = !newDay && prev && prev.author.pubkey === m.author.pubkey && m.ts - prev.ts < GROUP_SECONDS && !m.reply_to
              return (
                <MessageRow key={m.id} kit={kit} m={m} me={me} grouped={!!grouped && !m.notice && !msgs[i - 1]?.notice} day={newDay ? dayLabel(m.created_at) : null}
                  parent={m.reply_to ? byId.get(m.reply_to) ?? null : null} threadOpen={thread === m.id}
                  onReply={() => { setReplyTo(m); input.current?.focus() }} onReact={(e) => void toggle(m, e)} onDelete={() => void remove(m)}
                  onThread={() => setThread(m.id)} />
              )
            })}
            {pending.map((p) => (
              <li key={p.tempId} className="flex gap-3 px-4 py-1 pl-[3.75rem]">
                <div className="min-w-0 flex-1">
                  <p className={`m-0 whitespace-pre-wrap break-words text-sm ${p.failed ? 'text-crit' : 'text-muted-foreground'}`}>{p.text}</p>
                  <p className="m-0 text-xs text-muted-foreground">
                    {p.failed ? <>{chatT('notSent')} {p.failed} · <button type="button" className="font-medium underline" onClick={() => void send(p.text, p.reply_to, p.tempId)}>{chatT('sendAgain')}</button> · <button type="button" className="underline" onClick={() => setPending((ps) => ps.filter((x) => x.tempId !== p.tempId))}>{chatT('discard')}</button></> : chatT('sending')}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <form className="shrink-0 border-t border-border px-2 pb-2 pt-2 md:px-4" onSubmit={(e) => { e.preventDefault(); submit() }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
        onDrop={(e) => { const shot = pastedImage(e.dataTransfer); if (!shot) return; e.preventDefault(); if (!uploading) void uploadFile(shot) }}>
        {notice ? <p className="m-0 mb-1.5 flex items-center gap-2 text-xs text-crit" role="alert">{notice}<button type="button" aria-label={chatT('close')} onClick={() => setNotice(null)}><X className="size-3.5" /></button></p> : null}
        {replyTo ? (
          <p className="m-0 mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
            <CornerUpLeft className="size-3.5 shrink-0" /> <span className="min-w-0 flex-1 truncate">{chatT('replyingTo')} <b className="font-medium text-foreground">{replyTo.author.name}</b>: {replyTo.text}</span>
            <button type="button" aria-label={chatT('cancelReply')} onClick={() => setReplyTo(null)}><X className="size-3.5" /></button>
          </p>
        ) : null}
        <MentionList picker={picker} />
        <div className="flex items-end gap-2">
          <input ref={fileInput} type="file" hidden aria-label={words('upload')} disabled={uploading} onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ''
            if (file) void uploadFile(file)
          }} />
          <Button type="button" variant="ghost" size="icon" disabled={uploading} aria-label={uploading ? words('uploading') : words('upload')} onClick={() => fileInput.current?.click()}><Paperclip /></Button>
          <Textarea ref={input} value={draft} rows={1} placeholder={chatT('messagePlaceholder', { room: room.name })} aria-label={chatT('messageFor', { room: room.name })}
            className="max-h-40 min-h-10 flex-1 resize-none"
            // A screenshot pasted with Ctrl+V / Cmd+V is sent as a file; pasted words are left alone.
            onPaste={(e) => { const shot = pastedImage(e.clipboardData); if (!shot || uploading) return; e.preventDefault(); void uploadFile(shot) }}
            onChange={(e) => { setDraft(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px` }}
            // Enter sends, Shift+Enter is a new line; never while an input method is composing (Vietnamese Telex/VNI).
            // With the @ list open, Tab or Enter picks the first name.
            onKeyDown={(e) => {
              if (picker.onKey(e)) return
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); submit() }
            }} />
          <Button type="submit" size="icon" disabled={!draft.trim()} aria-label={words('send')}><SendHorizontal /></Button>
        </div>
      </form>
    </div>
    {thread ? <ThreadPanel key={thread} kit={kit} room={room} me={me} id={thread} incoming={incoming} onClose={() => setThread(null)} /> : null}
    </div>
  )
}

function MessageRow({ kit, m, me, grouped, day, parent, threadOpen, onReply, onReact, onDelete, onThread }: {
  kit: ChatKit; m: Message; me: Identity; grouped: boolean; day: string | null; parent: Message | null; threadOpen?: boolean
  onReply: () => void; onReact: (emoji: string) => void; onDelete: () => void; onThread?: () => void
}) {
  const { Button } = kit
  const [picker, setPicker] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const mine = m.author.pubkey === me.pubkey
  const canDelete = mine || me.can_manage
  const dayRow = day ? <li className="flex items-center gap-3 px-4 py-2 text-xs text-muted-foreground" aria-label={day}><span className="h-px flex-1 bg-border" />{day}<span className="h-px flex-1 bg-border" /></li> : null
  // A bot's notice: one quiet line, no avatar, no actions, never unread.
  if (m.notice) return (
    <>
      {dayRow}
      <li className="flex items-center gap-2 px-4 py-1 text-xs text-muted-foreground" data-message-id={m.id} data-notice="">
        <span className="flex w-8 shrink-0 justify-center"><Bell className="size-3.5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 truncate"><b className="font-medium">{m.author.name}</b> · {m.text}</span>
        <time className="shrink-0 tabular-nums" dateTime={m.created_at}>{hhmm(m.created_at)}</time>
      </li>
    </>
  )
  const named = mentionsMe(m, me)
  return (
    <>
      {dayRow}
      <li tabIndex={0} className={`group relative flex gap-3 px-4 outline-none hover:bg-muted/50 focus-visible:bg-muted/50 ${grouped ? 'py-0.5' : 'pt-2 pb-0.5'} ${named ? 'border-l-2 border-warn bg-warn-tint/40' : ''} ${threadOpen ? 'bg-action-tint/50' : ''}`} data-message-id={m.id} data-mentions-me={named ? '' : undefined}>
        <div className="w-8 shrink-0">
          {grouped ? <span className="hidden pt-0.5 text-[0.65rem] tabular-nums text-muted-foreground group-hover:block">{hhmm(m.created_at)}</span> : (
            <span data-chat-avatar className={`flex size-8 items-center justify-center rounded-full text-xs font-semibold ${m.author.kind === 'person' ? 'bg-action-tint text-action-ink' : 'bg-sunken text-muted-foreground'}`} aria-hidden="true">
              {m.author.kind === 'person' ? initials(m.author.name) : <MessagesSquare className="size-4" />}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {!grouped ? (
            <p className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="min-w-0 break-words text-sm font-semibold" title={m.author.name}>{m.author.name}</span>
              {m.author.kind !== 'person' ? <span className="rounded-sm bg-sunken px-1 text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">{m.author.kind === 'bot' ? 'bot' : chatT('system')}</span> : null}
              <time className="text-xs tabular-nums text-muted-foreground" dateTime={m.created_at}>{hhmm(m.created_at)}</time>
            </p>
          ) : null}
          {m.reply_to ? (
            <p className="m-0 flex items-center gap-1 truncate text-xs text-muted-foreground"><CornerUpLeft className="size-3 shrink-0" />{parent ? <><b className="font-medium">{parent.author.name}</b> {parent.text}</> : chatT('replyToOlder')}</p>
          ) : null}
          <MessageBody text={m.text} inline={(t, k) => <RichText key={k} text={t} me={me} />} />
          {m.reply_count && onThread ? (
            <button type="button" onClick={onThread} className="mt-0.5 flex items-center gap-1 text-xs font-medium text-action-ink underline-offset-4 hover:underline">
              <MessageSquare className="size-3.5" /> {chatT('replies', { count: m.reply_count })}
            </button>
          ) : null}
          {m.reactions.length ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {m.reactions.map((r) => (
                <button key={r.emoji} type="button" onClick={() => onReact(r.emoji)} aria-pressed={r.mine}
                  className="flex h-6 items-center gap-1 rounded-full border border-border px-2 text-xs tabular-nums transition-colors hover:bg-muted aria-pressed:border-action-ink aria-pressed:bg-action-tint">
                  <span>{r.emoji}</span>{r.count}
                </button>
              ))}
            </div>
          ) : null}
          {picker ? (
            <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label={chatT('pickReaction')}>
              {QUICK.map((e) => <button key={e} type="button" className="flex size-8 items-center justify-center rounded-md text-base hover:bg-muted" onClick={() => { setPicker(false); onReact(e) }}>{e}</button>)}
            </div>
          ) : null}
          {confirm ? (
            <p className="m-0 mt-1 flex items-center gap-2 text-xs">
              {chatT('deleteForAll')}
              <Button size="xs" variant="destructive" onClick={() => { setConfirm(false); onDelete() }}>{chatT('delete')}</Button>
              <Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>{chatT('cancel')}</Button>
            </p>
          ) : null}
        </div>
        <div className="absolute -top-3 right-4 hidden items-center rounded-md border border-border bg-background shadow-sm group-hover:flex group-focus-within:flex">
          <Button variant="ghost" size="icon-xs" aria-label={chatT('react')} title={chatT('react')} onClick={() => setPicker((v) => !v)}><SmilePlus /></Button>
          <Button variant="ghost" size="icon-xs" aria-label={chatT('reply')} title={chatT('reply')} onClick={onReply}><CornerUpLeft /></Button>
          {onThread ? <Button variant="ghost" size="icon-xs" aria-label={chatT('openThread')} title={chatT('openThread')} onClick={onThread}><MessageSquare /></Button> : null}
          {canDelete ? <Button variant="ghost" size="icon-xs" aria-label={chatT('delete')} title={mine ? chatT('deleteMine') : chatT('deleteAsAdmin')} onClick={() => setConfirm(true)}><Trash2 /></Button> : null}
        </div>
      </li>
    </>
  )
}

function NavItem({ current, onClick, icon, label, title, badge, strong, mention }: {
  current: boolean; onClick: () => void; icon: ReactNode; label: string; title?: string; badge?: number; strong?: boolean; mention?: boolean
}) {
  return (
    <button type="button" onClick={onClick} title={title} aria-current={current ? 'page' : undefined}
      className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors hover:bg-muted aria-[current=page]:bg-action-tint aria-[current=page]:text-action-ink md:h-8">
      {icon}
      <span className={`min-w-0 flex-1 truncate ${strong ? 'font-semibold text-foreground' : ''}`}>{label}</span>
      {mention ? <span className="flex size-5 items-center justify-center rounded-full bg-warn text-[0.65rem] font-bold text-background" aria-label={chatT('mentionsYou')}>@</span> : null}
      {badge ? <span className="rounded-full bg-primary px-1.5 text-xs font-medium tabular-nums text-primary-foreground">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  )
}

/** The people list for the @ picker: one read per page load, shared by every composer. */
let peopleOnce: Promise<Person[]> | null = null
function usePeople(): Person[] {
  const [people, setPeople] = useState<Person[]>([])
  useEffect(() => {
    peopleOnce ??= call<{ people: Person[] }>('/bridge/people').then((r) => (r.kind === 'ok' ? r.data.people : []))
    void peopleOnce.then(setPeople)
  }, [])
  return people
}

type Picker = { matches: Array<{ handle: string; name: string; kind: 'person' | 'bot' }>; pick: (handle: string) => void; onKey: (e: React.KeyboardEvent) => boolean }
/** "@" + letters right before the caret: up to 6 people (username or name, diacritics ignored) to insert as @username. */
function useMentionPicker(draft: string, setDraft: (s: string) => void, input: React.RefObject<HTMLTextAreaElement | null>): Picker {
  const people = usePeople()
  const caret = input.current?.selectionStart ?? draft.length
  const token = /(?:^|\s)@([\p{L}0-9._-]{0,30})$/u.exec(draft.slice(0, caret))
  const matches = useMemo(() => {
    if (!token) return []
    const q = fold(token[1]!)
    return people
      .map((p) => ({ handle: p.kind === 'bot' ? null : p.username, name: p.name, kind: p.kind }))
      .filter((p): p is { handle: string; name: string; kind: 'person' | 'bot' } => Boolean(p.handle))
      .filter((p) => fold(p.handle).startsWith(q) || fold(p.name).includes(q))
      .slice(0, 6)
  }, [people, token?.[1]])
  const pick = (handle: string) => {
    if (!token) return
    const start = caret - token[1]!.length - 1
    const next = `${draft.slice(0, start)}@${handle} ${draft.slice(caret)}`
    setDraft(next)
    requestAnimationFrame(() => { const el = input.current; if (el) { el.focus(); const at = start + handle.length + 2; el.setSelectionRange(at, at) } })
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (!matches.length || e.nativeEvent.isComposing) return false
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); pick(matches[0]!.handle); return true }
    return false
  }
  return { matches, pick, onKey }
}

function MentionList({ picker }: { picker: Picker }) {
  if (!picker.matches.length) return null
  return (
    <ul className="m-0 mb-1.5 flex list-none flex-wrap gap-1 p-0" role="listbox" aria-label={chatT('mentionPicker')}>
      {picker.matches.map((p, i) => (
        <li key={p.handle} role="option" aria-selected={i === 0}>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => picker.pick(p.handle)}
            className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs ${i === 0 ? 'border-action-ink bg-action-tint text-action-ink' : 'border-border hover:bg-muted'}`}>
            <AtSign className="size-3" /><b className="font-medium">{p.handle}</b><span className="text-muted-foreground">{p.name}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** A thread beside the room (a phone: over it): the message, its replies oldest first, and a reply box. */
function ThreadPanel({ kit, room, me, id, incoming, onClose }: {
  kit: ChatKit; room: RoomRow; me: Identity; id: string; incoming: { type: string; data: any; seq: number } | null; onClose: () => void
}) {
  const { Button, Textarea, Skeleton } = kit
  const [t, setT] = useState<Load<Thread>>({ kind: 'loading' })
  const [draft, setDraft] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const picker = useMentionPicker(draft, setDraft, input)
  const P = `/rooms/${encodeURIComponent(room.slug)}/messages`
  const load = useCallback(async () => { setT({ kind: 'loading' }); setT(await call<Thread>(`${P}/${id}/thread`)) }, [P, id])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (incoming?.type !== 'message' || incoming.data.room !== room.slug || incoming.data.reply_to !== id) return
    const m = incoming.data as Message
    setT((x) => (x.kind === 'ok' && !x.data.replies.some((r) => r.id === m.id) ? { kind: 'ok', data: { ...x.data, replies: [...x.data.replies, m] } } : x))
  }, [incoming, room.slug, id])
  const submit = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    const r = await post<Message>(P, { text, reply_to: id })
    setSending(false)
    if (r.kind !== 'ok') { setErr(r.message); return }
    setDraft('')
    setErr(null)
    setT((x) => (x.kind === 'ok' && !x.data.replies.some((y) => y.id === r.data.id) ? { kind: 'ok', data: { ...x.data, replies: [...x.data.replies, r.data] } } : x))
  }
  const row = (m: Message) => (
    <li key={m.id} className={`flex gap-2.5 px-3 py-1.5 ${mentionsMe(m, me) ? 'border-l-2 border-warn bg-warn-tint/40' : ''}`}>
      <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold ${m.author.kind === 'person' ? 'bg-action-tint text-action-ink' : 'bg-sunken text-muted-foreground'}`} aria-hidden="true">
        {m.author.kind === 'person' ? initials(m.author.name) : <BotIcon className="size-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2"><span className="min-w-0 break-words text-sm font-semibold" title={m.author.name}>{m.author.name}</span><time className="text-xs tabular-nums text-muted-foreground" dateTime={m.created_at}>{hhmm(m.created_at)}</time></p>
        <MessageBody text={m.text} inline={(t, k) => <RichText key={k} text={t} me={me} />} />
      </div>
    </li>
  )
  return (
    <aside className="absolute inset-0 z-20 flex flex-col bg-background md:static md:z-auto md:w-80 md:shrink-0 md:border-l md:border-border" aria-label={chatT('threadReplies')}>
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
        <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" />
        <h3 className="m-0 flex-1 font-sans text-sm font-semibold">{chatT('threadHead')} <span className="font-normal text-muted-foreground">#{room.name}</span></h3>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={chatT('closeThread')}><X /></Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto py-2" data-thread-state={t.kind}>
        {t.kind === 'loading' ? <div className="grid gap-3 px-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
          : t.kind !== 'ok' ? <p className="m-0 px-3 text-sm text-crit">{t.message} <button type="button" className="font-medium underline" onClick={() => void load()}>{chatT('retry')}</button></p>
            : (
              <ol className="m-0 list-none p-0">
                {row(t.data.root)}
                <li className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{t.data.replies.length ? chatT('replies', { count: t.data.replies.length }) : chatT('noReplies')}<span className="h-px flex-1 bg-border" /></li>
                {t.data.replies.map(row)}
              </ol>
            )}
      </div>
      <form className="shrink-0 border-t border-border p-2" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        {err ? <p className="m-0 mb-1 text-xs text-crit" role="alert">{err}</p> : null}
        <MentionList picker={picker} />
        <div className="flex items-end gap-2">
          <Textarea ref={input} value={draft} rows={1} placeholder={chatT('replyInThread')} aria-label={chatT('replyInThread')} className="max-h-32 min-h-10 flex-1 resize-none"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (picker.onKey(e)) return
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); void submit() }
            }} />
          <Button type="submit" size="icon" disabled={!draft.trim() || sending} aria-label={chatT('sendReply')}><SendHorizontal /></Button>
        </div>
      </form>
    </aside>
  )
}

/** One message in a list across rooms (mentions, search): the room, who, when, the text; opens the room at its thread. */
function ResultRow({ m, me, rooms, onOpen }: { m: Message; me: Identity; rooms?: RoomRow[]; onOpen: (m: Message) => void }) {
  const name = rooms?.find((r) => r.slug === m.room)?.name ?? m.room
  return (
    <li>
      <button type="button" onClick={() => onOpen(m)} className="flex w-full gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted" data-result-id={m.id}>
        <span data-chat-avatar className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${m.author.kind === 'person' ? 'bg-action-tint text-action-ink' : 'bg-sunken text-muted-foreground'}`} aria-hidden="true">
          {m.author.kind === 'person' ? initials(m.author.name) : <BotIcon className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-0.5 font-medium text-foreground"><Hash className="size-3" />{name}</span>
            <span>{m.author.name}</span>
            <time className="tabular-nums" dateTime={m.created_at}>{dayLabel(m.created_at)} {hhmm(m.created_at)}</time>
          </span>
          <span className="mt-0.5 line-clamp-3 block whitespace-pre-wrap break-words text-sm"><RichText text={m.text} me={me} files={false} /></span>
        </span>
      </button>
    </li>
  )
}

function ViewHeader({ kit, icon, title, sub, onBack }: { kit: ChatKit; icon: ReactNode; title: string; sub?: string; onBack: () => void }) {
  const { Button } = kit
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
      <Button variant="ghost" size="icon-sm" className="min-h-11 min-w-11 md:hidden" onClick={onBack} aria-label={chatT('backToRooms')}><ArrowLeft /></Button>
      {icon}
      <h2 className="m-0 shrink-0 font-sans text-sm font-semibold">{title}</h2>
      {sub ? <p className="m-0 min-w-0 flex-1 truncate text-xs text-muted-foreground">{sub}</p> : null}
    </header>
  )
}

function MentionsView({ kit, me, onBack, onOpen, incoming }: {
  kit: ChatKit; me: Identity; onBack: () => void; onOpen: (m: Message) => void; incoming: { type: string; data: any; seq: number } | null
}) {
  const { Button, Skeleton, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } = kit
  const [list, setList] = useState<Load<{ messages: Message[] }>>({ kind: 'loading' })
  const load = useCallback(async () => { setList({ kind: 'loading' }); setList(await call<{ messages: Message[] }>('/mentions')) }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (incoming?.type !== 'message' || !mentionsMe(incoming.data as Message, me)) return
    const m = incoming.data as Message
    setList((x) => (x.kind === 'ok' && !x.data.messages.some((y) => y.id === m.id) ? { kind: 'ok', data: { messages: [m, ...x.data.messages] } } : x))
  }, [incoming, me])
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ViewHeader kit={kit} icon={<AtSign className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />} title={chatT('mentions')} sub={chatT('mentionsAbout', { username: me.username })} onBack={onBack} />
      <div className="min-h-0 flex-1 overflow-y-auto" data-view-state={list.kind === 'ok' ? (list.data.messages.length ? 'ready' : 'empty') : list.kind}>
        {list.kind === 'loading' ? <div className="grid gap-3 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
          : list.kind !== 'ok' ? (
            <div className="flex h-full items-center justify-center p-4"><Empty><EmptyHeader><EmptyMedia variant="icon"><WifiOff /></EmptyMedia><EmptyTitle as="h3">{chatT('cannotLoad')}</EmptyTitle><EmptyDescription>{list.message}</EmptyDescription></EmptyHeader><Button variant="outline" onClick={() => void load()}><RefreshCw /> {chatT('retry')}</Button></Empty></div>
          ) : list.data.messages.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4"><Empty><EmptyHeader><EmptyMedia variant="icon"><AtSign /></EmptyMedia><EmptyTitle as="h3">{chatT('noMentions')}</EmptyTitle><EmptyDescription>{chatT('noMentionsAbout', { username: me.username })}</EmptyDescription></EmptyHeader></Empty></div>
          ) : <ol className="m-0 list-none divide-y divide-border p-0">{list.data.messages.map((m) => <ResultRow key={m.id} m={m} me={me} onOpen={onOpen} />)}</ol>}
      </div>
    </div>
  )
}

function SearchView({ kit, me, rooms, onBack, onOpen }: { kit: ChatKit; me: Identity; rooms: RoomRow[]; onBack: () => void; onOpen: (m: Message) => void }) {
  const { Button, Skeleton, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } = kit
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '')
  const [room, setRoom] = useState('')
  const [res, setRes] = useState<{ kind: 'idle' } | Load<SearchResult>>({ kind: 'idle' })
  const [asked, setAsked] = useState('')
  const run = useCallback(async (query: string, inRoom: string) => {
    const text = query.trim()
    if (text.length < 2) { setRes({ kind: 'error', status: 422, message: chatT('searchTooShort') }); return }
    const url = new URL(window.location.href); url.searchParams.set('q', text); window.history.replaceState(null, '', url)
    setAsked(text)
    setRes({ kind: 'loading' })
    setRes(await call<SearchResult>(`/search?q=${encodeURIComponent(text)}${inRoom ? `&room=${encodeURIComponent(inRoom)}` : ''}`))
  }, [])
  useEffect(() => { if (q.trim().length >= 2) void run(q, '') }, []) // ?q= in the link: search at once
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ViewHeader kit={kit} icon={<Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />} title={chatT('search')} sub={chatT('searchAbout')} onBack={onBack} />
      <form className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-2 py-2 md:px-4" onSubmit={(e) => { e.preventDefault(); void run(q, room) }} role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder={chatT('searchPlaceholder')} aria-label={chatT('keywords')}
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label={chatT('room')} className="h-9 max-w-40 rounded-md border border-input bg-background px-2 text-sm">
          <option value="">{chatT('allRooms')}</option>
          {rooms.map((r) => <option key={r.slug} value={r.slug}>#{r.name}</option>)}
        </select>
        <Button type="submit"><Search /> {chatT('find')}</Button>
      </form>
      <div className="min-h-0 flex-1 overflow-y-auto" data-view-state={res.kind === 'ok' ? (res.data.messages.length ? 'ready' : 'empty') : res.kind}>
        {res.kind === 'idle' ? <p className="m-0 p-4 text-sm text-muted-foreground">{chatT('searchIdle', { count: (1000).toLocaleString(numberLocale()) })}</p>
          : res.kind === 'loading' ? <div className="grid gap-3 p-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
            : res.kind !== 'ok' ? <p className="m-0 p-4 text-sm text-crit" role="alert">{res.message}</p>
              : res.data.messages.length === 0 ? (
                <div className="flex h-full items-center justify-center p-4"><Empty><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle as="h3">{chatT('noMatch', { q: asked })}</EmptyTitle><EmptyDescription>{chatT('noMatchAbout', { count: res.data.searched.toLocaleString(numberLocale()) })}</EmptyDescription></EmptyHeader></Empty></div>
              ) : (
                <>
                  <p className="m-0 px-4 pt-3 text-xs text-muted-foreground">{chatT('matches', { n: res.data.messages.length, q: asked, count: res.data.searched.toLocaleString(numberLocale()) })}</p>
                  <ol className="m-0 list-none divide-y divide-border p-0">{res.data.messages.map((m) => <ResultRow key={m.id} m={m} me={me} rooms={rooms} onOpen={onOpen} />)}</ol>
                </>
              )}
      </div>
    </div>
  )
}

export default ChatBlockPage
