// origin: siso build. A yes from a chat somebody has on their phone anyway. Whoever wants gets what waits for them there, with two buttons;
// what is pressed is held against who they are, what they may, and how the thing stands at that moment. A card goes out through the one way
// out (`server/send.ts`), so it goes once. Telegram: https://core.telegram.org/bots/api. WhatsApp: the number customers write to. Zalo: the Official
// Account of the business (`comms-router/zalo-oa.ts` reads and checks what comes in). It draws no buttons, so there each answer has a short number.
import { asksOf } from '../asks.ts'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Change } from '../base/model.ts'
import { nameOf } from '../apps/names.ts'
import { answerable, cardOf, endedSays, numbered, type Card, type Ended } from '../chat/card.ts'
import { tells, wholeOf } from '../chat/told.ts'
import { CHAT_NAME, CHAT_WAYS, type ChatsNow, type ChatWay } from '../chat/names.ts'
import type { Came, Sender } from '../wires/wire.ts'
import { equal } from '../wires/whatsapp.ts'
import { parseZaloOaWebhookEvent, type ZaloOaParseResult } from '../comms-router/index.ts'
import type { Ask } from '../modules.tsx'
import { newKey } from '../doors/keys.ts'
import { CARRY, underneath } from './carry.ts'
import { CARD, type Leaving, type Send } from './send.ts'
import { limits } from './limits.ts'
import type { Keep } from './sql.ts'
import type { Values } from './vault.ts'
import { tokenOver, withToken } from './zalo.ts'

const MINUTE = 60_000, DAY = 86_400_000
/** So long a word that connects a chat is good, and so old may be what comes in; so long somebody has to write why not. */
const CODE_LASTS = 10 * MINUTE, FRESH = 5 * MINUTE, WHY_LASTS = 15 * MINUTE
/** WhatsApp takes a free word from us for a day after they last wrote. Zalo for two; after that each one costs the business something, so none goes. */
const WINDOW: Partial<Record<ChatWay, number>> = { whatsapp: DAY - 10 * MINUTE, zalo: 2 * DAY - 10 * MINUTE }
/** The answers of a card where no button can be drawn: its own two figures, and one for what it does. */
const DOES = ['y', 'n', 'w', 'b']
const ANSWER = /^\s*(\d{2})([1-4])\s*$/, TYPED = /(?:^|\s)(\d{4})[\s-]?(\d{4})\s*$/
/** After so long an answer that did not get there is tried again. */
const AGAIN: readonly number[] = [2_000, 30_000]
const SOON = 1_500, LOOK = MINUTE, MOST = 3, KEPT = 60 * DAY, MOST_UPDATE = 200_000, MOST_WHY = 600
const STOP = /^\/?(stop|dừng|dung)$/i, API = 'https://api.telegram.org/bot'

interface Link { id: string; person: string; way: ChatWay; to: string; at: number; /** They last wrote to us, or pressed. */ heard: number; /** What was told there: asked for once. */ told: string[]; /** They said no and write down why. */ why?: { card: string; at: number } }
/** It sent the word, and waits for somebody signed in to say that it is theirs. Not kept: after a new start they ask for a new word. */
interface Waits { id: string; person: string; way: ChatWay; to: string; name: string; handle: string; check: string; until: number }
interface Kept extends Card { /** Its two figures, where it is answered with a number. */ tag?: string; /** The mark of all that a yes would be said to when it was written. */ seal?: string; /** It says something else by now: the card that stands in its place. */ newer?: string; key: string; link: string; person: string; ask: string; at: number; made: number; /** The service's name for the message. */ ref?: string; done?: Ended }
type Said = Card & { /** It asks why. */ why?: true; /** Nothing to press any more. */ over?: true; /** Not said again where a message cannot be changed. */ quiet?: true }

const digest = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (one) => one.toString(16).padStart(2, '0')).join('')
const bytes = (text: string) => new TextEncoder().encode(text), keyOf = (one: Ask) => `${one.id} ${one.at}`

export async function openChats({ allows, keep, box, seat, tell, shut, inFront, send, keys, address, way, off, lined, now = Date.now }: {
  allows?(person: string): boolean
  keep: Keep; box: Box
  /** Theirs, as it is written in from this chat: what comes from there is taken only while the chat is connected (`isOver`). */
  seat: (person: string, link: string) => Promise<Box>
  /** This chat is connected no more: what was open for it is closed. */
  shut?: (link: string) => void
  /** A word to them in the workspace. */
  tell: (person: string, words: string) => Promise<void>
  inFront: (person: string) => boolean
  send: Pick<Send, 'add' | 'rules' | 'welcome'>
  /** What each service has given us, and the number people write to. */
  keys: (way: ChatWay) => Promise<Values | null>
  address?: string; way: typeof fetch
  /** A house that is only shown: it writes to nobody. */
  off?: boolean
  /** Something stands in the line now. */
  lined?: () => void
  /** For a test. */
  now?: () => number
}) {
  const { secrets } = keep, HOOK = 'chats/telegram', base = address?.startsWith('https:') ? address.replace(/\/$/, '') : undefined
  const read = async <T>(prefix: string) => (await secrets.list(prefix)).map(([, text]) => JSON.parse(text) as T)
  const drawings = new Map<string, number>(), again = new Set<ReturnType<typeof setTimeout>>()
  let links = await read<Link>('chat/'), over = false, timer: ReturnType<typeof setTimeout> | undefined, looked = 0, last: Promise<unknown> = Promise.resolve()
  const cards = new Map((await read<Kept>('card/')).map((one) => [one.key, one])), codes = new Map<string, { person: string; way: ChatWay; until: number }>(), wrote = new Map<string, string>()
  const slow = limits(keep, 'chats'), often = slow.slowed('connect', 12, 60 * MINUTE), odd = slow.slowed('odd', 60, MINUTE), guess = slow.slowed('guess', 6, 60 * MINUTE), dealt = slow.ahead('dealt')
  await slow.ready()
  const waits = new Map<string, Waits>()
  /** Brought twice, it counts once, also after a new start: kept for as long as it could still be taken for a new one. */
  const knocked = (whom: string, id: number | string) => { if (dealt.has(whom, String(id))) return true; dealt.add(whom, String(id), Date.now() + FRESH + MINUTE); return false }
  // What a server before this one kept as it is, is kept as its mark from now on.
  const plain = await secrets.get(HOOK); if (plain && !plain.startsWith('h:')) await secrets.put(HOOK, `h:${await digest(plain)}`)
  let hooking: Promise<unknown> = Promise.resolve()
  /** One after the other: two presses at once are one answer, and one card that says so. */
  const alone = <T>(run: () => Promise<T>): Promise<T> => { const next = last.then(run); last = next.catch(() => {}); return next }
  const lang = () => box.one('house', 'house')!.lang, say = (en: string, vi: string) => (lang() === 'vi' ? vi : en)
  const rules = () => (off ? undefined : box.one('house', 'house')?.chats), first = (id?: string) => called(box.one('person', id))
  const may = (person: string, which: ChatWay) => { const one = box.one('person', person); return !!one && allows?.(person) !== false && !one.left && !one.agent && one.access !== 'guest' && !!rules()?.from.includes(which) }
  const isOver = (link: string) => !links.some((one) => one.id === link)
  const putLink = async (one: Link) => { links = [...links.filter((each) => each.id !== one.id), one]; await secrets.put(`chat/${one.id}`, JSON.stringify(one)); if (isOver(one.id)) await secrets.take(`chat/${one.id}`) }
  /** A link that was dropped meanwhile is not written again: nothing comes back that somebody ended. */
  const keepLink = async (id: string, part: Partial<Link>): Promise<Link | undefined> => { const one = links.find((each) => each.id === id); if (!one) return undefined; const next = { ...one, ...part }; await putLink(next); return links.find((each) => each.id === id) }
  const keepCard = async (one: Kept) => { if (isOver(one.link)) return; cards.set(one.key, one); await secrets.put(`card/${one.key}`, JSON.stringify(one)) }
  const dropCard = async (key: string) => { cards.delete(key); drawings.delete(key); await secrets.take(`card/${key}`) }
  /** At once for all of them, before anything is waited for: a press that is under way finds them gone. */
  const drops = async (some: Link[]) => {
    const those = new Set(some.map((one) => one.id)), theirs = [...cards.values()].filter((one) => those.has(one.link)); if (!those.size) return
    links = links.filter((one) => !those.has(one.id)); for (const one of theirs) cards.delete(one.key)
    for (const id of those) shut?.(id)
    for (const id of those) await secrets.take(`chat/${id}`)
    for (const one of theirs) await secrets.take(`card/${one.key}`)
  }
  const drop = (one: Link) => drops([one])
  /** Words and waiting chats of theirs, or all that nobody may use any more. */
  const forget = (which: (one: { person: string; way: ChatWay; until: number }) => boolean) => { for (const some of [codes, waits]) for (const [id, one] of some) if (one.until < now() || which(one)) some.delete(id) }
  const linkOf = (which: ChatWay, to: string) => links.find((one) => one.way === which && one.to === to), open = (one: Link) => { const most = WINDOW[one.way]; return !most || now() - one.heard < most }
  const waiting = (me: Box) => asksOf(me, lang()).filter(answerable)
  /** The card of a question as it stands now, and the mark of everything its yes is said to. */
  const cardFor = async (me: Box, ask: Ask): Promise<{ card: Card; seal: string }> => { const whole = wholeOf(me, ask), card = cardOf(me, ask, lang(), rules() ?? {}, whole === undefined ? null : ask.changes ? tells(me, ask.changes) ?? null : []); return { card, seal: await digest(JSON.stringify([card.words, whole])) } }

  // ---- what we say there at once: an answer to what they did a moment ago
  const buttons = (key: string, said: Said): [string, string][] => (said.over || said.open ? [] : said.why ? [[`w.${key}`, say('No, without a reason', 'Không, khỏi nêu')], [`b.${key}`, say('Back', 'Quay lại')]] : [[`y.${key}`, said.yes!], ...(said.no ? [[`n.${key}`, said.no] as [string, string]] : [])])
  /** Where there are no buttons, what they would do stands in the words, each with its number. Two cards never have the same one, so an answer
   *  that comes late is never taken for another question. */
  const dressed = (link: Pick<Link, 'way'>, card: Pick<Kept, 'key' | 'tag'>, said: Said): { words: string; buttons?: [string, string][] } => {
    const all = buttons(card.key, said)
    if (link.way !== 'zalo') return { words: said.words, buttons: all }
    return { words: numbered(said.words, all.map(([id, title]) => [`${card.tag}${DOES.indexOf(id[0]!) + 1}`, title]), lang()) }
  }
  const tagFor = (link: Link): { tag?: string } => {
    if (link.way !== 'zalo') return {}
    const had = [...cards.values()].filter((one) => one.link === link.id && one.tag).sort((a, z) => z.made - a.made), taken = new Set(had.filter((one, n) => n < 60 || (!one.done && !one.newer)).map((one) => one.tag)), free = Array.from({ length: 90 }, (_, n) => String(n + 10)).filter((one) => !taken.has(one))
    return { tag: free.length ? free[crypto.getRandomValues(new Uint32Array(1))[0]! % free.length] : had.at(-1)!.tag }
  }
  const linkTo = (page: string) => (base ? { link: { words: say('Open', 'Mở'), to: `${base}/#/${page}` } } : {})
  const page = (href: string) => href.replace(/^#?\/?/, '')
  async function telegram(method: string, body: unknown): Promise<{ ok: boolean; sure: boolean; result?: unknown }> {
    const token = (await keys('telegram'))?.token
    if (!token) return { ok: false, sure: true }
    try {
      const answer = await way(`${API}${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(12_000) }), said = (await answer.json()) as { ok?: boolean; result?: unknown }
      return { ok: said.ok === true, sure: true, result: said.result }
    } catch { return { ok: false, sure: false } }
  }
  /** It did not get there: tried again a little later, as long as it is still what we would say. Twice said is better than never. */
  const later = (waits: readonly number[], still: () => boolean, work: (rest: readonly number[]) => Promise<unknown>) => {
    const [next, ...rest] = waits; if (next === undefined || over) return
    const timer = setTimeout(() => { again.delete(timer); if (!over && still()) void work(rest).catch((error) => console.error(error)) }, next); again.add(timer)
  }
  async function write(link: Pick<Link, 'way' | 'to'>, words: string, more: Parameters<typeof underneath>[0] = {}, still = () => true, waits: readonly number[] = AGAIN, came?: (ref: string) => Promise<unknown>): Promise<string | undefined> {
    const values = await keys(link.way); if (!values) return undefined
    const sent = await CARRY[link.way].send({ id: '', to: link.to, house: '', words, ...more }, values, way).catch(() => ({ unsure: true }) as const)
    if ('later' in sent || 'unsure' in sent) later(waits, still, async (rest) => { const ref = await write(link, words, more, still, rest, came); if (ref) await came?.(ref) })
    return 'ref' in sent && typeof sent.ref === 'string' && sent.ref ? sent.ref : undefined
  }
  /** Meanwhile the chat may have been taken away from them, and the thing answered somewhere else. */
  const mayStill = (link: Link) => !isOver(link.id) && may(link.person, link.way), waitsOn = (key: string) => { const card = cards.get(key); return !!card && !card.done && !card.newer }
  /** The card as it stands now: the same message on Telegram; WhatsApp changes none, so there it is said below it. */
  async function show(link: Link, card: Kept, said: Said, href = 'home') {
    if (isOver(link.id)) return
    const { words, ...drawn } = dressed(link, card, said), more = { ...drawn, ...(said.open || said.over ? linkTo(page(href)) : {}) }
    // Drawn once more meanwhile, an older drawing is not sent after it.
    const drawing = (drawings.get(card.key) ?? 0) + 1, still = () => drawings.get(card.key) === drawing && mayStill(link) && (!!said.over || waitsOn(card.key)); drawings.set(card.key, drawing)
    const redraw = async (waits: readonly number[]): Promise<void> => { if (!(await telegram('editMessageText', { chat_id: link.to, message_id: Number(card.ref), text: said.words, link_preview_options: { is_disabled: true }, reply_markup: underneath(more) })).sure) later(waits, still, redraw) }
    if (link.way === 'telegram' && card.ref) await redraw(AGAIN)
    else if (!said.quiet) await write(link, words, more, still)
  }
  const ended = (card: Kept) => endedSays(card, card.done!, card.done!.by && first(card.done!.by), lang(), box.one('house', 'house')?.zone)

  // ---- what goes out
  /** Who answered it elsewhere: a proposal says so itself, of the rest whoever wrote it last. */
  const byWhom = (ask: string): Pick<NonNullable<Kept['done']>, 'by' | 'yes'> => {
    for (const id of ask.split(' ')) { const deed = box.one('deed', id); if (deed?.said) return { by: deed.said.by, yes: deed.state === 'done' ? true : deed.state === 'no' ? false : undefined }; const by = wrote.get(id); if (by && !box.one('person', by)?.agent) return { by } }
    return {}
  }
  async function flush() {
    if (over) return
    const old = now() - KEPT; let put = false
    for (const one of [...cards.values()]) if (one.made < old) await dropCard(one.key)
    for (const link of [...links]) {
      if (over) return
      if (!may(link.person, link.way)) { await drop(link); continue }
      const me = await seat(link.person, link.id), asks = waiting(me), there = new Map(asks.map((one) => [one.id, one]))
      for (const card of cards.values()) if (card.link === link.id && !card.done && !card.newer && !there.has(card.ask)) { const done: Kept = { ...card, done: { ...byWhom(card.ask), at: now() } }; await keepCard(done); if (link.way === 'telegram' && done.ref) await show(link, done, { words: ended(done), over: true }) }
      const { presence } = box.one('person', link.person)!
      if (inFront(link.person) || presence === 'busy' || presence === 'off' || !open(link)) continue
      const fresh = asks.filter((one) => (one.by !== link.person || !!one.app) && !link.told.includes(keyOf(one)))
      if (!fresh.length) continue
      // Written down before it goes: after a power cut it is in the line once, or it is not told, and stands in the workspace all the same.
      const told = [...link.told.filter((one) => asks.some((each) => keyOf(each) === one)), ...fresh.map(keyOf)]
      if (!(await keepLink(link.id, { told }))) continue
      put = true
      if (fresh.length > MOST) { await send.add({ once: `card.${link.id}.${fresh.length}.${keyOf(fresh[0]!)}`, way: link.way, to: link.to, kind: CARD, about: '', by: link.person, alone: true, until: now() + DAY, words: say(`${fresh.length} things wait for you`, `${fresh.length} việc đang chờ bạn`) + '\n' + fresh.slice(0, 6).map((one) => one.title).join('\n').slice(0, 700), ...linkTo('home') }, now()); continue }
      for (const ask of fresh) {
        const made_ = await cardFor(me, ask), card: Kept = { key: newKey(), link: link.id, person: link.person, ask: ask.id, at: ask.at, made: now(), seal: made_.seal, ...tagFor(link), ...made_.card }
        await keepCard(card); if (isOver(link.id)) break
        const made = await send.add({ once: `card.${link.id}.${keyOf(ask)}`, way: link.way, to: link.to, kind: CARD, about: card.key, by: link.person, alone: true, until: Math.min(ask.until && ask.until > now() ? ask.until : Infinity, now() + DAY), ...dressed(link, card, card), ...(card.open ? linkTo(page(ask.href)) : {}) }, now())
        if ('not' in made) { await dropCard(card.key); if (made.not === 'stopped') { await drop(link); break } }
      }
    }
    wrote.clear()
    if (put) lined?.()
  }
  const soon = (ms: number) => { if (!over && links.length) timer ??= setTimeout(() => { timer = undefined; void alone(flush).catch((error) => console.error(error)) }, ms) }

  // ---- what comes in
  /** One press. Everything is asked again here: who they are, whether the question is theirs, whether it still waits, whether it still says the same. */
  async function press(link: Link, does: string, key: string): Promise<unknown> {
    const card = cards.get(key)
    if (!card || card.link !== link.id) return write(link, say('This question is long over.', 'Câu hỏi này đã qua lâu rồi.'))
    if (card.done) return show(link, card, { words: ended(card), over: true })
    // Another card stands in its place: this one answers nothing any more, however often it is pressed.
    if (card.newer) return show(link, card, { words: `${card.words}\n\n${say('This has changed since. Answer on the card below.', 'Nội dung đã thay đổi. Hãy trả lời ở thẻ bên dưới.')}`, over: true })
    const me = await seat(link.person, link.id), ask = waiting(me).find((one) => one.id === card.ask)
    if (!ask) { const done: Kept = { ...card, done: { ...byWhom(card.ask), at: now() } }; await keepCard(done); return show(link, done, { words: ended(done), over: true }) }
    const { card: here, seal } = await cardFor(me, ask)
    // Something is not as it was when they read it: nothing is done, and what it is now comes as a card of its own, with buttons of its own.
    if (seal !== card.seal) return anew(link, card, ask, here, seal)
    if (here.open) return show(link, card, { ...here, words: `${here.words}\n\n${say('This one is answered in the workspace.', 'Việc này phải trả lời trong không gian làm việc.')}` }, ask.href)
    if (does === 'b') { await keepLink(link.id, { why: undefined }); return show(link, card, here) }
    if (does === 'n' && ask.refuse) { await keepLink(link.id, { why: { card: key, at: now() } }); return show(link, card, { ...here, why: true, words: `${here.words}\n\n${say('Write why not, in one message. Or without a reason:', 'Hãy viết lý do trong một tin nhắn. Hoặc không nêu lý do:')}` }) }
    return settle(link, card, me, ask, does === 'y')
  }
  async function anew(link: Link, card: Kept, ask: Ask, here: Card, seal: string) {
    const next: Kept = { key: newKey(), link: link.id, person: link.person, ask: ask.id, at: ask.at, made: now(), seal, ...tagFor(link), ...here }, old: Kept = { ...card, newer: next.key }
    await keepCard(next); await keepCard(old); await keepLink(link.id, { why: undefined })
    await show(link, old, { words: `${card.words}\n\n${say('This has changed since. Answer on the card below.', 'Nội dung đã thay đổi. Hãy trả lời ở thẻ bên dưới.')}`, over: true, quiet: true })
    if (isOver(link.id)) return
    const kept = async (ref: string) => { const card = cards.get(next.key); if (card) await keepCard({ ...card, ref }) }
    const { words, ...drawn } = dressed(link, next, here), ref = await write(link, `${say('This has changed. Look again:', 'Nội dung đã thay đổi. Hãy xem lại:')}\n\n${words}`, { ...drawn, ...(here.open ? linkTo(page(ask.href)) : {}) }, () => mayStill(link) && waitsOn(next.key), AGAIN, kept)
    if (ref) await kept(ref)
  }
  async function settle(link: Link, card: Kept, me: Box, ask: Ask, yes: boolean, why?: string) {
    const failed = () => show(link, card, { ...card, words: `${card.words}\n\n${say('That did not go through. Open it to see why.', 'Chưa thực hiện được. Hãy mở để xem lý do.')}`, over: true }, ask.href)
    if (isOver(link.id)) return
    try { await (yes ? ask.yes!.run() : ask.refuse && (why || !ask.no) ? ask.refuse(why ?? '') : ask.no!.run()) } catch { return failed() }
    if ((await me.settled()).state === 'refused' || waiting(me).some((one) => keyOf(one) === keyOf(ask))) return failed()
    const done: Kept = { ...card, done: { by: link.person, yes, at: now() } }
    await keepLink(link.id, { why: undefined }); await keepCard(done)
    return show(link, done, { words: `${ended(done)}${why ? `\n“${why}”` : ''}`, over: true })
  }
  /** Something they wrote. Says whether it was for us. */
  async function wroteTo(link: Link, words: string): Promise<boolean> {
    if (STOP.test(words.trim())) { await drop(link); await write(link, say('This chat is no longer connected. Nothing more comes here.', 'Đoạn chat này đã ngắt kết nối. Sẽ không còn tin nào nữa.')); return true }
    const { why } = link, card = why && now() - why.at < WHY_LASTS ? cards.get(why.card) : undefined
    if (!card || card.done || !words.trim()) return false
    const me = await seat(link.person, link.id), ask = waiting(me).find((one) => one.id === card.ask), here = ask && await cardFor(me, ask)
    if (!ask?.refuse || !here || here.card.open || here.seal !== card.seal) { await press(link, 'b', card.key); return true }
    await settle(link, card, me, ask, false, words.trim().slice(0, MOST_WHY)); return true
  }
  /** The word that joins this chat with somebody. The first chat that sends it spends it, and then only waits: who sent it may be anybody who saw the
   *  picture on their screen. Whoever asked for the word sees who it is, and says so (`says`). Nothing of them is told here until then. */
  async function connects(which: ChatWay, to: string, words: string, who: Pick<Sender, 'name' | 'user'>): Promise<boolean> {
    const typed = which === 'zalo' ? TYPED.exec(words) : null, word = typed ? `${typed[1]}${typed[2]}` : which === 'zalo' ? undefined : /(?:^|[\s=])([\w-]{24})\s*$/.exec(words)?.[1]
    // Eight figures can be guessed at, one in a hundred million at a time: after a few wrong ones nobody listens to this chat for an hour.
    if (typed && guess(to)) return false
    const hash = word && await digest(word), code = hash ? codes.get(hash) : undefined
    if (!hash || !code || code.way !== which) return false
    // Zalo brings no name along. It is asked for one only here, of somebody who sent the word: of a customer who merely writes, never. While it answers,
    // the word may have been taken back.
    const name = which === 'zalo' ? await zaloName(to) : who.name, there = codes.delete(hash); forget(() => false)
    if (!there || code.until < now() || !may(code.person, which)) { await write({ way: which, to }, say('That word is over. Ask for a new one in the workspace.', 'Mã này đã hết hạn. Hãy lấy mã mới trong không gian làm việc.')); return true }
    // It answers for somebody else: nothing of theirs is touched, and nobody is told whose it is.
    if ([...links, ...waits.values()].some((one) => one.way === which && one.to === to && one.person !== code.person)) { await write({ way: which, to }, say('This chat is connected already. Write “stop” here first, then ask for a new word.', 'Đoạn chat này đã được kết nối. Hãy nhắn “dừng” ở đây trước, rồi lấy mã mới.')); return true }
    forget((one) => one.person === code.person && one.way === which)
    const check = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000).padStart(4, '0'), one: Waits = { id: newKey(), person: code.person, way: which, to, name: nameOf(name), handle: which === 'telegram' ? (/^\w{3,64}$/.test(who.user ?? '') ? `@${who.user}` : '') : `…${to.replace(/\D/g, '').slice(-4)}`, check, until: now() + CODE_LASTS }
    waits.set(one.id, one)
    await write({ way: which, to }, say(`One more step. Go back to the page you came from: it asks whether this chat is yours, and shows the number ${check}.`, `Còn một bước. Hãy quay lại trang vừa mở: trang sẽ hỏi đoạn chat này có phải của bạn không, kèm số ${check}.`)); return true
  }
  const heardFrom = (link: Link) => keepLink(link.id, { heard: now() })
  /** They may not any more, and find out here. */
  const barred = async (link: Link) => { if (may(link.person, link.way)) return false; await drop(link); await write(link, say('This chat is no longer connected.', 'Đoạn chat này không còn được kết nối.')); return true }

  // ---- the address Telegram knocks at
  const said = (status: number) => new Response(status === 200 ? 'ok' : 'No.', { status, headers: { 'cache-control': 'no-store', 'content-type': 'text/plain' } })
  async function door(request: Request, from: string, body: (request: Request, most: number) => Promise<Uint8Array | null>): Promise<Response> {
    if (request.method !== 'POST') return said(405)
    const mark = await secrets.get(HOOK)
    if (!mark || !equal(bytes(`h:${await digest(request.headers.get('x-telegram-bot-api-secret-token') ?? '')}`), bytes(mark))) return said(odd(from) ? 429 : 401)
    const raw = await body(request, MOST_UPDATE); let given: Record<string, any>
    if (!raw) return said(413)
    try { given = JSON.parse(new TextDecoder().decode(raw)) as Record<string, any> } catch { return said(400) }
    const { message, callback_query: pressed } = given && typeof given === 'object' ? given : {} as Record<string, any>
    // Only somebody alone with it: in a group anybody could press.
    const alike = (chat: any, who: any) => chat?.type === 'private' && Number.isSafeInteger(who?.id) && chat.id === who.id && !who.is_bot
    await alone(async () => {
      // Brought twice, it counts once.
      const n = given?.update_id as unknown; if (Number.isSafeInteger(n) && knocked(`telegram ${(pressed ?? message)?.from?.id}`, n as number)) return
      if (pressed && typeof pressed.id === 'string' && alike(pressed.message?.chat, pressed.from)) {
        const [, does, key] = /^([ynwb])\.([\w-]{24})$/.exec(String(pressed.data)) ?? []
        // Telegram takes this only for a press of just now. What it kept for us while we were away is not done any more.
        const { ok } = await telegram('answerCallbackQuery', { callback_query_id: pressed.id })
        // Who this is, is read now and not before: while Telegram answered, somebody may have ended it.
        const link = linkOf('telegram', String(pressed.from.id))
        if (!ok || !link || !does || !key || await barred(link)) return
        const card = cards.get(key); if (card && !card.ref && card.link === link.id && Number.isSafeInteger(pressed.message.message_id)) await keepCard({ ...card, ref: String(pressed.message.message_id) })
        const mine = await heardFrom(link); if (mine) await press(mine, does, key)
        return
      }
      if (!message || typeof message.text !== 'string' || !alike(message.chat, message.from) || now() - Number(message.date) * 1000 > FRESH) return
      const to = String(message.from.id), link = linkOf('telegram', to)
      if (await connects('telegram', to, message.text, { name: [message.from.first_name, message.from.last_name].filter((one) => typeof one === 'string').join(' '), user: typeof message.from.username === 'string' ? message.from.username : undefined }) || !link || await barred(link)) return
      const mine = await heardFrom(link); if (mine && !(await wroteTo(mine, message.text))) await write(link, say('Here you only answer with the buttons. “stop” ends it.', 'Ở đây bạn chỉ trả lời bằng nút bấm. Nhắn “dừng” để ngắt.'))
    })
    return said(200)
  }
  /** The address Zalo brings to whatever people write to the Official Account. Most of them are customers: what is not for us is left to the account. */
  async function zalo(request: Request, from: string, body: (request: Request, most: number) => Promise<Uint8Array | null>): Promise<Response> {
    if (request.method !== 'POST') return said(405)
    // Whatever is not proven to come from Zalo gets one and the same answer, so nobody learns from it whether there are keys here, or what was wrong.
    const no = () => said(odd(from) ? 429 : 401), values = await keys('zalo'), raw = values && await body(request, MOST_UPDATE); if (!values || !raw) return no()
    let read: ZaloOaParseResult
    try { read = parseZaloOaWebhookEvent({ isolatedHouseId: box.one('house', 'house')!.id, secret: values.hook!, appId: values.app!, signature: request.headers.get('x-zevent-signature'), rawBody: raw, nowMs: now(), mode: 'zalo-mac', maxPastSkewMs: FRESH }) } catch { return no() /* a key too short to prove anything with */ }
    // From Zalo, and only of no use here, or late: taken all the same. Zalo brings it again and again otherwise.
    if (!read.ok) return ['ZALO_EVENT_UNSUPPORTED', 'ZALO_TIMESTAMP_EXPIRED'].includes(read.code) ? said(200) : no()
    const { message } = read, given = JSON.parse(new TextDecoder().decode(raw)) as { recipient?: { id?: unknown } }
    if (read.eventName !== 'user_send_text' || String(given.recipient?.id) !== values.oa) return said(200)
    const to = message.senderId
    // A customer who writes to the shop. Nothing of theirs is asked for or kept here, and nobody's answer waits behind it.
    if (!linkOf('zalo', to) && !(codes.size && TYPED.test(message.text))) return said(200)
    await alone(async () => {
      if (knocked(`zalo ${to}`, message.messageId)) return
      const link = linkOf('zalo', to)
      if (codes.size && await connects('zalo', to, message.text, {}) || !link || await barred(link)) return
      const mine = await heardFrom(link), [, tag, does] = ANSWER.exec(message.text) ?? []; if (!mine) return
      const card = tag && [...cards.values()].filter((one) => one.link === mine.id && one.tag === tag).sort((a, z) => z.made - a.made)[0]
      if (card) return void await press(mine, DOES[Number(does) - 1]!, card.key)
      if (!(await wroteTo(mine, message.text))) await write(mine, say('Here you only answer with the number that stands on a card. “stop” ends it.', 'Ở đây bạn chỉ trả lời bằng số ghi trên thẻ. Nhắn “dừng” để ngắt.'))
      soon(SOON)
    })
    return said(200)
  }
  /** What they are called there. Asked for only when a chat is being connected, so whoever asked for the word sees whose it is. */
  const zaloName = async (id: string): Promise<string> => {
    const values = await keys('zalo'); if (!values) return ''
    const ask = async (token: string) => (await (await way(`https://openapi.zalo.me/v3.0/oa/user/detail?data=${encodeURIComponent(JSON.stringify({ user_id: id }))}`, { headers: { access_token: token }, redirect: 'manual', signal: AbortSignal.timeout(8_000) })).json()) as { error?: unknown; data?: { display_name?: unknown } }
    try { const { data } = await withToken(values, ask, (one) => tokenOver(one.error)); return typeof data?.display_name === 'string' ? data.display_name : '' } catch { return '' }
  }
  /** What our own people sent to the number customers write to. What is not for us goes on to the inbox. */
  const staff = (came: Came[]): Promise<Came[]> => alone(async () => {
    const rest: Came[] = []
    for (const one of came) {
      const to = one.who.phone ?? one.who.user ?? ''
      if (codes.size && now() - one.at < FRESH && await connects('whatsapp', to, one.words, one.who)) continue
      const link = linkOf('whatsapp', to), [, does, key] = /^([ynwb])\.([\w-]{24})$/.exec(one.press ?? '') ?? []
      if (!link) { rest.push(one); continue }
      if (await barred(link)) { if (!does) rest.push(one); continue }
      if (now() - one.at > FRESH) { if (does) await write(link, say('That came late, so nothing was done. Press again.', 'Tin đến trễ nên chưa làm gì. Hãy bấm lại.')); else rest.push(one); continue }
      const mine = await heardFrom(link); soon(SOON)
      if (!mine) { if (!does) rest.push(one) } else if (does && key) await press(mine, does, key); else if (!(await wroteTo(mine, one.words))) rest.push(one)
    }
    return rest
  })

  // ---- for the page
  const why = async (which: ChatWay): Promise<ChatsNow['ways'][number]['why']> => (!(await keys(which)) ? 'key' : !base ? 'address' : (await send.rules()).on[which] === true ? undefined : 'off')
  return {
    door, zalo, staff, isOver,
    heard(changes: readonly Pick<Change, 'item' | 'by'>[]) { if (!links.length) return; for (const { item, by } of changes) wrote.set(item, by); soon(SOON) },
    look() { if (links.length && now() - looked > LOOK) { looked = now(); soon(0) } },
    /** Whether a card in the line is still needed, and may still go there: it may have waited longer than the service takes our words for nothing. */
    wants: ({ about, way: by, dest }: Leaving) => { const one = about ? cards.get(about) : undefined; if (about && (!one || one.done || one.newer)) return false; const link = one ? links.find((each) => each.id === one.link) : links.find((each) => each.way === by && each.to === dest); return !!link && open(link) },
    async went({ about, ref }: Leaving) { const one = cards.get(about); if (one && ref) await keepCard({ ...one, ref }) },
    async list(person: string): Promise<ChatsNow> {
      const from = CHAT_WAYS.filter((one) => may(person, one))
      return { ways: await Promise.all(from.map(async (one) => { const no = await why(one); return { way: one, ...(no ? { why: no } : {}) } })), asks: [...waits.values()].filter((one) => one.person === person && one.until > now() && may(person, one.way)).map(({ id, way: which, name, handle, check, until }) => ({ id, way: which, name, handle, check, until })), mine: links.filter((one) => one.person === person).map(({ way: which, at, heard }) => ({ way: which, at, ...(WINDOW[which] ? { until: heard + WINDOW[which] } : {}) })) }
    },
    /** The address that opens their chat with a word in it that only this person can have. */
    async connect(person: string, which: ChatWay): Promise<{ to: string; word?: string } | { no: 'may' | 'often' | 'other' | 'quiet' | NonNullable<Awaited<ReturnType<typeof why>>> }> {
      if (!may(person, which)) return { no: 'may' }
      const no = await why(which)
      if (no) return { no }
      if (often(person)) return { no: 'often' }
      let name = ''
      if (which === 'telegram') {
        const me = await telegram('getMe', {}), hook = await telegram('getWebhookInfo', {}), mine = `${base}/in/telegram`, there = (hook.result as { url?: string } | undefined)?.url
        name = (me.result as { username?: string } | undefined)?.username ?? ''
        if (!me.ok || !hook.ok || !/^\w{3,64}$/.test(name)) return { no: 'quiet' }
        // This bot answers somewhere else already: that is not taken away from whoever has it.
        if (there && there !== mine) return { no: 'other' }
        // A new one each time, and only its mark is kept: whoever reads what is kept here cannot knock as Telegram.
        const next = hooking.then(async () => { const secret = newKey() + newKey(), { ok } = await telegram('setWebhook', { url: mine, secret_token: secret, allowed_updates: ['message', 'callback_query'], max_connections: 5 }); if (ok) await secrets.put(HOOK, `h:${await digest(secret)}`); return ok })
        hooking = next.catch(() => {}); if (!(await next)) return { no: 'quiet' }
      } else if (which === 'zalo') name = (await keys('zalo'))?.oa ?? ''
      else { name = ((await keys('whatsapp'))?.line ?? '').replace(/\D/g, ''); if (name.length < 7) return { no: 'quiet' } }
      forget((one) => one.person === person && one.way === which)
      // Zalo's address opens the chat and brings nothing along, so there the word is short enough to type.
      const typed = which === 'zalo' ? String(crypto.getRandomValues(new Uint32Array(1))[0]! % 100_000_000).padStart(8, '0') : '', word = typed || newKey(); codes.set(await digest(word), { person, way: which, until: now() + CODE_LASTS })
      if (typed) return { to: `https://zalo.me/${name}`, word: `${typed.slice(0, 4)} ${typed.slice(4)}` }
      return { to: which === 'telegram' ? `https://t.me/${name}?start=${word}` : `https://wa.me/${name}?text=${encodeURIComponent(`${say('Connect my chat:', 'Kết nối chat của tôi:')} ${word}`)}` }
    },
    /** Whoever asked for the word says whether the chat that sent it is theirs. Only this connects it. */
    says: (person: string, which: ChatWay, id: string, yes: boolean): Promise<'done' | 'over' | 'taken'> => alone(async () => {
      const one = waits.get(id); if (!one || one.person !== person || one.way !== which) return 'over'
      waits.delete(id); if (one.until < now() || !may(person, which)) return 'over'
      const { to } = one
      if (!yes) { await write(one, say('This chat was not connected.', 'Đoạn chat này chưa được kết nối.')); return 'done' }
      if (links.some((each) => each.way === which && each.to === to && each.person !== person)) return 'taken'
      // One chat of a kind for each person.
      await drops(links.filter((each) => each.way === which && each.person === person))
      await send.welcome(which, to); if (!may(person, which)) return 'over'
      await putLink({ id: newKey(), person, way: which, to, at: now(), heard: now(), told: [] })
      await write(one, say(`Hello ${first(person)}. What waits for your answer at ${box.one('house', 'house')!.name} comes here from now on. Write “stop” to end it.`, `Chào ${first(person)}. Từ giờ, việc chờ bạn trả lời ở ${box.one('house', 'house')!.name} sẽ đến đây. Nhắn “dừng” để ngắt.`))
      const called = [one.name, one.handle].filter(Boolean).join(' '), name = CHAT_NAME[which]
      await tell(person, say(`A chat on ${name} was connected to you: ${called}. It can answer what waits for you. If it is not yours, end it in your settings.`, `Một đoạn chat trên ${name} vừa được kết nối với bạn: ${called}. Đoạn chat này trả lời được việc chờ bạn. Nếu không phải của bạn, hãy ngắt trong phần cài đặt.`))
      soon(0); return 'done'
    }),
    leave: (person: string, which: ChatWay) => { forget((one) => one.person === person && one.way === which); return drops(links.filter((each) => each.person === person && each.way === which)) },
    /** Somebody left, or changed their password. Gone at once, whatever is under way. */
    gone: (person: string) => { forget((one) => one.person === person); return drops(links.filter((each) => each.person === person)) },
    /** The owner changed the rules, or who somebody is. Where nobody may any more, Telegram stops knocking. */
    async turned() {
      forget((one) => !may(one.person, one.way)); await drops(links.filter((one) => !may(one.person, one.way)))
      if (!rules()?.from.includes('telegram') && (await secrets.take(HOOK))) await telegram('deleteWebhook', {})
    },
    /** Everything that was begun is through. For a test, and before the server stops. */
    async quiet() { if (!over && timer) { clearTimeout(timer); timer = undefined; await alone(flush) } await last },
    stop() { over = true; clearTimeout(timer); timer = undefined; for (const one of again) clearTimeout(one); again.clear() },
  }
}
export type Chats = Awaited<ReturnType<typeof openChats>>
