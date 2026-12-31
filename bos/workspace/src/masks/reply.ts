// origin: siso build. Somebody wrote on the website chat or in the inbox (any wire): drafts by default so a person sends,
// and only answers alone when the owner turned it on for the topics they named. Every figure, price, date and promise is
// verified by code (`stranger.ts`), and anything unknown, upset, or asking for a human hands over to a person.
import type { Box } from '../base/box.ts'
import { agentOn } from '../cover/agent.ts'
import { newId, type Deed, type Lang, type Turn } from '../base/model.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { answer, give, nextFor, note, turnsOf } from '../inbox/threads.ts'
import type { limits as counted } from '../server/limits.ts'
import type { Keep } from '../server/sql.ts'
import { cameTo } from '../shop/shops.ts'
import { atOnce, later } from '../base/cut.ts'
import { ForbiddenFieldError } from './products.ts'
import type { Door } from './door.ts'
import { asksPersonal, askFor, checkSaid, factsFor, isUpset, matchesTopics, wantsPerson } from './stranger.ts'

/** What wrote such an answer, where a turn says which rule did. */
export const BY_ITSELF = 'stranger'
/** Sensible default cap on AI answers to strangers per day across all channels until an owner sets another. */
export const DEFAULT_DAILY_STRANGERS = 100
const MINUTE = 60_000, LONGEST = 45_000, MOST = 4_000
export interface Replies { box: Box; door: Pick<Door, 'can' | 'answers' | 'ask'>; keep?: Pick<Keep, 'secrets'>; inTurn: <T>(run: () => Promise<T>) => Promise<T>; limits: ReturnType<typeof counted>; now?: () => number }
/** The way to show who they are, as far as there is one here. */
export function proveLine(box: Pick<Box, 'all'>, at: string, lang: Lang): string {
  const page = box.all('buyer').some((one) => one.page)
  return lang === 'vi'
    ? `Việc này là của riêng một người, nên chúng tôi cần biết chắc đó là bạn. ${page ? `Mở trang của bạn bằng mã gửi tới số điện thoại hoặc email bạn đã để lại: ${at}/t . ` : ''}Đơn đặt trên web có đường dẫn riêng trong tin nhắn chúng tôi đã gửi khi bạn đặt. Hoặc chờ ở đây, sẽ có người trả lời.`
    : `That is private to one person, so we have to be sure it is you. ${page ? `Open your own page with a code we send to the phone or e-mail you gave us: ${at}/t . ` : ''}An order from the web has a link of its own in the message we sent when you ordered. Or wait here: somebody will answer.`
}
export const laterLine = (lang: Lang) => (lang === 'vi' ? 'Câu này để người của chúng tôi trả lời bạn cho đúng. Sẽ có người trả lời ở đây.' : 'We would rather have a person answer that properly. Somebody will answer you here.')
const englishHints = new Set('hello hi i my you your the are is have can do does how what when where which'.split(' '))
export function langOf(text: string, house: Lang): Lang {
  // Vietnamese letters with tone marks occupy U+1EA0 through U+1EF9.
  if (/[đăâêôơư\u1ea0-\u1ef9]/i.test(text)) return 'vi'
  return text.split(/\W+/).some(word => englishHints.has(word.toLowerCase())) ? 'en' : house
}

function handoverText(why: 'human' | 'upset' | 'unknown' | 'private', lang: Lang): string {
  if (lang === 'vi') {
    return why === 'human' ? 'Khách muốn nói chuyện trực tiếp với nhân viên. Đã chuyển cho người phụ trách.'
      : why === 'upset' ? 'Khách có vẻ không hài lòng hoặc khiếu nại. Đã chuyển cho người phụ trách.'
        : why === 'private' ? 'Khách hỏi về thông tin đơn hàng hoặc thông tin cá nhân. Đã chuyển cho người phụ trách.'
          : 'Chưa đủ thông tin đã xác minh trong hệ thống để trả lời. Đã chuyển cho người phụ trách.'
  }
  return why === 'human' ? 'Customer asked to speak with a person. Handed over.'
    : why === 'upset' ? 'Customer appears upset or raised a complaint. Handed over.'
      : why === 'private' ? 'Customer asked about private or order details. Handed over.'
        : 'Could not verify the answer from business records. Handed over to a person.'
}

export function openReplies({ box, door, keep, inTurn, limits, now = Date.now }: Replies) {
  const each = limits.slowed('each', 12, 60 * MINUTE), all = limits.slowed('all', 300, 60 * MINUTE), queues = new Map<string, Promise<unknown>>(), dailyCounts = new Map<string, number>()
  const dailyKey = (day: string) => `atwork/strangers/${day}`
  async function takeDailySlot(limit: number): Promise<boolean> {
    if (limit <= 0) return false
    const day = dayIn(now(), zoneOf(box))
    let used = dailyCounts.get(day)
    if (used === undefined) {
      const raw = keep ? await keep.secrets.get(dailyKey(day)) : null
      used = raw ? Math.max(0, Number(raw) || 0) : 0
    }
    if (used >= limit) return false
    const next = used + 1
    dailyCounts.set(day, next)
    if (keep) await keep.secrets.put(dailyKey(day), String(next))
    return true
  }
  /** The words, unless one of the house speaks here themselves, or an agent of the house has this account now. */
  const talk = (id: string) => {
    const thread = box.one('thread', id)
    if (!thread || thread.unwanted || agentOn(box, thread, now())) return
    const turns = turnsOf(box.all('turn'), id)
    return turns.some((one) => one.way === 'out' && one.by && now() - one.at < 30 * MINUTE) ? undefined : { thread, turns }
  }
  const draftActor = (): string => {
    const agent = box.all('person').find((one) => one.agent && !one.off && !one.left)
    return agent?.id ?? box.all('person').find((one) => one.access === 'owner' && !one.left)?.id ?? ''
  }
  async function put(id: string, turn: Turn, words: string, settled: boolean) {
    await inTurn(async () => {
      const here = talk(id); if (!here) return
      // Told once is enough: the same line twice in a row says nothing.
      const last = here.turns.findLast((one) => one.way === 'out'); if (!settled && last?.words === words && now() - last.at < 30 * MINUTE) return
      box.together(() => { answer(box, here.thread, { id: `${turn.id}-a`, words, via: BY_ITSELF }, ''); if (settled && !here.turns.some((one) => one.way === 'in' && one.at > turn.at)) { const { since: _since, until: _until, ...rest } = box.one('thread', id)!; box.put('thread', { ...rest, state: 'waiting' }) } })
      await box.settled()
    })
  }
  async function putDraft(id: string, turn: Turn, words: string, titles: string[]) {
    await inTurn(async () => {
      const here = talk(id); if (!here) return
      const deedId = `draft-${turn.id}`
      if (box.one('deed', deedId)) return
      const by = draftActor(), at = now(), turnId = `${turn.id}-d`
      const draftTurn: Turn = { id: turnId, thread: id, way: 'out', by, at, words, state: 'sending', draft: by }
      const vi = box.one('house', 'house')?.lang === 'vi', why = titles.length ? `${vi ? 'Đã đối chiếu với' : 'Checked against'}: ${titles.join(', ')}` : vi ? 'Đã đối chiếu với dữ liệu của doanh nghiệp' : 'Checked against business records'
      const deed: Deed = {
        id: deedId, by, at, tool: 'say', state: 'asks',
        told: `${vi ? 'Thư trả lời nháp cho' : 'Draft reply to'} ${here.thread.who.name}`, why,
        changes: [{ id: newId(), of: 'turn', item: turnId, was: null, now: draftTurn, by, at }],
      }
      box.quietly(() => { box.put('deed', deed) })
      await box.settled()
    })
  }
  async function handOver(id: string, turn: Turn, why: 'human' | 'upset' | 'unknown' | 'private', webLine?: string) {
    await inTurn(async () => {
      const here = talk(id), house = box.one('house', 'house')
      if (!here || !house) return
      const noteId = `handover-${turn.id}`
      box.together(() => {
        if (!here.thread.whose) {
          const person = nextFor(box, [], now())
          if (person) give(box, here.thread, person, draftActor(), handoverText(why, house.lang))
        }
        if (!box.one('turn', noteId)) {
          note(box, here.thread, handoverText(why, house.lang), draftActor())
        }
        if (webLine && here.thread.wire === 'web') {
          const last = here.turns.findLast((one) => one.way === 'out')
          if (last?.words !== webLine || now() - last.at >= 30 * MINUTE) {
            answer(box, here.thread, { id: `${turn.id}-a`, words: webLine, via: BY_ITSELF }, '')
          }
        }
      })
      await box.settled()
    })
  }
  async function one(id: string, turn: Turn, at: string) {
    const here = talk(id), house = box.one('house', 'house')
    // A mail that may be from somebody else, or that a machine sent by itself, waits for a person: answering one feeds a thief or a loop.
    if (turn.unsure || turn.auto) return
    if (!here || !house || house.still || box.one('turn', `${turn.id}-a`) || box.one('deed', `draft-${turn.id}`)) return
    const replyCfg = house.ai?.reply
    const webOn = here.thread.wire === 'web' && door.answers()
    const inboxOn = Boolean(replyCfg?.on && door.can)
    if (!webOn && !inboxOn) return

    const lang = langOf(turn.words, house.lang)
    const numbers = [...box.all('order'), ...box.all('bill')].map((of) => of.number ?? '').filter(Boolean)
    const isPrivate = (words: string) => asksPersonal(words, numbers)
    if (isPrivate(turn.words)) {
      if (here.thread.wire === 'web') return put(id, turn, proveLine(box, at, lang), false)
      return handOver(id, turn, 'private')
    }
    if (wantsPerson(turn.words)) return handOver(id, turn, 'human', here.thread.wire === 'web' ? laterLine(lang) : undefined)
    if (isUpset(turn.words)) return handOver(id, turn, 'upset', here.thread.wire === 'web' ? laterLine(lang) : undefined)

    await limits.ready()
    if (each(id) || all('all')) {
      return here.thread.wire === 'web' ? put(id, turn, laterLine(lang), false) : undefined
    }
    const dailyCap = replyCfg?.daily ?? DEFAULT_DAILY_STRANGERS
    if (!(await takeDailySlot(dailyCap))) {
      return handOver(id, turn, 'unknown', here.thread.wire === 'web' ? laterLine(lang) : undefined)
    }
    const before = here.turns.filter((of) => of.way === 'in' && of.at < turn.at && turn.at - of.at < 60 * MINUTE && !isPrivate(of.words)).slice(-3).map((of) => later(of.words, 300)), question = turn.words.slice(0, 1_000)
    // What is said of the shop is of the one they wrote in from.
    const open = cameTo(box, here.thread.id)
    let given: ReturnType<typeof factsFor>
    try {
      given = factsFor(box, [...before.slice(-1).map(atOnce), question].join(' '), open?.on ? open.shop : undefined, house.lang, at)
    } catch (error) {
      if (!(error instanceof ForbiddenFieldError)) throw error
      await keep?.secrets.put('masks/blocked/' + turn.id, JSON.stringify({ at: now(), paths: error.paths }))
      return handOver(id, turn, 'unknown', here.thread.wire === 'web' ? laterLine(lang) : undefined)
    }
    let words = '', good = false
    try {
      const said = door.ask({ who: 'stranger', id, shown: true }, askFor(later(turn.words, 1_000), before), given.found)[Symbol.asyncIterator](), end = now() + LONGEST
      for (;;) {
        let stop: ReturnType<typeof setTimeout> | undefined
        const next = await Promise.race([said.next(), new Promise<null>((done) => { stop = setTimeout(() => done(null), Math.max(1, end - now())) })]).finally(() => { clearTimeout(stop) })
        if (!next || words.length > MOST) { void Promise.resolve(said.return?.()).catch(() => {}); words = ''; break }
        if (next.done) break
        words += next.value
      }
      const checked = checkSaid(given.restore?.(words) ?? words, given); good = checked.ok; if (checked.ok) words = checked.words
    } catch (error) { console.error(error instanceof Error ? error.message : 'The model did not answer') }

    if (!good) {
      return handOver(id, turn, 'unknown', here.thread.wire === 'web' ? laterLine(lang) : undefined)
    }

    const topics = replyCfg?.topics?.map((one) => one.trim()).filter(Boolean) ?? []
    const sendAlone = topics.length
      ? matchesTopics(question, topics)
      : webOn
    if (sendAlone) return put(id, turn, words, true)
    return putDraft(id, turn, words, given.found.map((one) => one.title))
  }
  /** A message is written down: answered after it, never before, and one after the other in one talk. */
  return (turn: Turn, at: string): Promise<unknown> => {
    const { thread: id } = turn, next = (queues.get(id) ?? Promise.resolve()).then(() => one(id, turn, at)).catch((error) => console.error(error)).finally(() => { if (queues.get(id) === next) queues.delete(id) })
    queues.set(id, next); return next
  }
}
