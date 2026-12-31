// origin: a partner's sign-in, taken over as rules. Account access and recovery.
// Keep credentials out of diagnostics. Only a server-issued recovery link may
// remove an owner's authenticator without proof from the owner.
import { needsStep } from '../base/line.ts'
import { newId, type Person, type StepBack, type Way } from '../base/model.ts'
import { SPARE, addressOf, fromText, newKey, newSpare, spareOf, stepOf } from './code.ts'
import type { Doors } from './doors.ts'
import type { Seal } from './seal.ts'
import { isLegacyPbkdf2Word, isWord, keepWord, weak } from './secret-word.ts'
import type { Here } from './sight.ts'
import type { Keep } from './sql.ts'
import { openTries } from './tries.ts'

const HOUR = 3_600_000, BACK_KEPT = 400 * 24 * HOUR
/** Hourly account limit. Recovery remains available when app codes are suspended. */
export const MOST_CODES = 10
interface Word { name: string; word: string; at: number }
interface Step { /** Sealed. */ key: string; /** Since when it is asked. Not there: begun, and no code has shown yet that the app has it. */ on?: number; /** The last step a code was taken for. */ used: number; spare: string[]; wrong?: { n: number; from: number } }
type Say = (en: string, vi: string) => string
/** Why somebody is not let in or something is not done, with the status it is answered with. */
export class Shut extends Error { readonly status: number; readonly wait: number; constructor(status: number, words: string, wait = 0) { super(words); this.status = status; this.wait = wait } }

const hash = async (words: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words)))))
export async function openWays({ keep, here, doors, seal, say, tell, house, changed }: { /** Somebody chose a new password in place of an old one. */ changed?(person: string): Promise<void>; keep: Keep; here: Here; doors: Doors; seal: Seal; say: Say; /** Said to somebody in the workspace, as news. */ tell(person: string, words: string): void; house(): string }) {
  const { secrets } = keep, tries = await openTries(keep, 'ways')
  const read = async <T>(key: string) => { const text = await secrets.get(key); return text ? (JSON.parse(text) as T) : null }, put = (key: string, value: unknown) => secrets.put(key, JSON.stringify(value))
  const writeBack = async (who: string, by: string): Promise<StepBack> => {
    const now = Date.now(), cut = now - BACK_KEPT
    for (const [key, text] of await secrets.list('stepback/')) if ((JSON.parse(text) as StepBack).at < cut) await secrets.take(key)
    const one: StepBack = { id: newId(), who, by, at: now }
    await put(`stepback/${one.id}`, one)
    return one
  }
  const backsFor = async (person: string, owner: boolean): Promise<StepBack[]> => (await secrets.list('stepback/')).map(([, text]) => JSON.parse(text) as StepBack).filter((one) => owner || one.who === person).sort((a, z) => z.at - a.at).slice(0, 50)
  const whoHas = async (): Promise<string[]> => (await secrets.list('step/')).flatMap(([key, text]) => ((JSON.parse(text) as Step).on ? [key.slice(5)] : []))
  // One code at a time: sent twice at the same moment it is still taken once.
  let line: Promise<unknown> = Promise.resolve()
  const turn = <T>(run: () => Promise<T>): Promise<T> => { const next = line.then(run, run); line = next.catch(() => {}); return next }
  const plain = (name: string) => name.normalize('NFKC').trim().toLowerCase()
  /** By the name they chose, else by their email when it is only theirs: the page asks for either, and fills in the email. */
  const whose = async (name: string) => {
    const all = (await secrets.list('word/')).flatMap(([key, text]) => { const person = key.slice(5), they = here.one('person', person); return they && !they.agent && !they.left ? [{ person, email: they.email, ...(JSON.parse(text) as Word) }] : [] }), mail = all.filter((one) => name && plain(one.email ?? '') === name)
    return all.find((one) => plain(one.name) === name) ?? (mail.length === 1 ? mail[0] : undefined)
  }
  const slow = (wait: number) => { const many = Math.max(1, Math.ceil(wait / 60_000)); return new Shut(429, say(`Too many wrong tries. Wait ${many === 1 ? 'a minute' : `${many} minutes`}, then try again.`, `Sai quá nhiều lần. Hãy đợi ${many} phút rồi thử lại.`), wait) }
  const wrongCode = () => new Shut(403, say('That code is not right. Take the one the app shows now.', 'Mã chưa đúng. Hãy dùng mã ứng dụng đang hiện.'))
  const on = async (person: string) => !!(await read<Step>(`step/${person}`))?.on
  /** Verify a second factor and record its use to prevent replay. */
  const taken = (person: string, code: string, /** Behind a password: a wrong one counts for the person. In an open page it does not, or whoever sits there could shut them out. */ counts: boolean): Promise<'app' | 'printed' | 'wrong' | 'stopped'> => turn(async () => {
    const live = doors.current(person)
    const one = await read<Step>(`step/${person}`), typed = code.replace(/\s/g, ''), now = Date.now()
    if (!one?.on) return 'wrong'
    if (/^\d{6}$/.test(typed)) {
      const many = one.wrong && (one.wrong.n >= MOST_CODES || now - one.wrong.from < HOUR) ? one.wrong : { n: 0, from: now }
      if (many.n >= MOST_CODES) return 'stopped'
      const key = await seal.open(`step/${person}`, one.key), step = key ? await stepOf(fromText(key), typed, one.used, now, live) : null
      if (!live()) throw wrongCode()
      if (step !== null) { await put(`step/${person}`, { ...one, used: step, wrong: undefined }); return 'app' }
      if (counts) { await put(`step/${person}`, { ...one, wrong: { ...many, n: many.n + 1 } }); if (many.n + 1 === MOST_CODES) tell(person, say('Somebody has your password and guesses at your code. Choose a new password.', 'Có người biết mật khẩu của bạn và đang đoán mã. Hãy đổi mật khẩu.')) }
      return 'wrong'
    }
    const spare = spareOf(typed), mark = spare && await hash(spare)
    if (!live() || !mark || !one.spare.includes(mark)) return 'wrong'
    await put(`step/${person}`, { ...one, spare: one.spare.filter((each) => each !== mark), wrong: undefined })
    return 'printed'
  })
  const stopped = () => new Shut(429, say('Too many wrong codes. Use one of your printed codes, or ask an owner for a link.', 'Sai mã quá nhiều lần. Hãy dùng mã đã in, hoặc xin chủ một liên kết.'))
  const upgradeLegacy = async (person: string, expectedHash: string | undefined, rawWord: string, live?: () => boolean) => {
    if (!isLegacyPbkdf2Word(expectedHash)) return
    const upgraded = await keepWord(rawWord)
    await turn(async () => {
      if (live && !live()) return
      const current = await read<Word>(`word/${person}`)
      if (current && current.word === expectedHash) await put(`word/${person}`, { ...current, word: upgraded } satisfies Word)
    })
  }
  /** The password of whoever sits at an open page, once more. */
  const proves = async (person: string, session: string, word: string) => {
    const own = await read<Word>(`word/${person}`), one = await tries.take(`open ${session}`, session)
    if (one.wait) throw slow(one.wait)
    if (!(await isWord(word, own?.word))) throw new Shut(403, say('That is not your password now.', 'Đây không phải mật khẩu hiện tại của bạn.'))
    await upgradeLegacy(person, own?.word, word, doors.current(person))
    one.right()
  }
  const showsCode = async (person: string, session: string, code: string) => {
    const one = await tries.take(`code ${session}`, session)
    if (one.wait) throw slow(one.wait)
    const how = await taken(person, code, false)
    if (how === 'stopped') throw stopped()
    if (how === 'wrong') throw wrongCode()
    one.right()
  }
  /** Who has a password. Known by heart: who gets what is asked in the middle of a turn. */
  const guards = new Map((await secrets.list('word/')).map(([key]) => [key.slice(5), doors.current(key.slice(5))]))
  const check = (me: Person, session: string) => {
    if (doors.isOver(session) || !doors.current(me.id)()) throw new Shut(401, say('Sign in first.', 'Hãy đăng nhập trước.'))
  }
  const printed = async () => { const all = Array.from({ length: SPARE }, newSpare); return { all, kept: await Promise.all(all.map((one) => hash(spareOf(one)!))) } }
  return {
    appTry: (name: string, from: string) => tries.take(plain(name), from),
    guarded: (person: string) => guards.get(person)?.() ?? false,
    /** Whoever sits at an open page shows once more that it is them. How often they may try is counted by whoever asks (sure.ts). */
    async shows(person: string, given: { word: string } | { code: string }) { return 'word' in given ? isWord(given.word.slice(0, 1_000), (await read<Word>(`word/${person}`))?.word) : ['app', 'printed'].includes(await taken(person, given.code, false)) },
    hasStep: on,
    /** Does anybody here have a password? Then the door asks for it first. */
    async any() { return (await secrets.list('word/')).length > 0 },
    /** Who it is, or that a code is wanted too. Everything that is not that is one and the same no. */
    async enter(given: { name: string; word: string; code: string }, request: Request, from: string): Promise<{ person: string } | { code: true }> {
      const name = plain(given.name).slice(0, 200), they = await whose(name), one = await tries.take(they ? plain(they.name) : name, from, they && await doors.device.of(request, they.person))
      if (one.wait) throw slow(one.wait)
      const live = they && doors.current(they.person)
      const word = given.word.slice(0, 1_000)
      if (!(await isWord(word, they?.word)) || !live?.()) throw new Shut(403, say('That name and password do not fit.', 'Tên và mật khẩu không khớp.'))
      const person = they!.person
      if (await on(person)) {
        if (!given.code) { one.back(); return { code: true } }
        const how = await taken(person, given.code, true)
        if (how === 'stopped') throw stopped()
        if (how === 'wrong') throw wrongCode()
      }
      if (!live()) throw wrongCode()
      await upgradeLegacy(person, they?.word, word, live)
      one.right()
      return { person }
    },
    /** Somebody comes with a link: does it need a code too? Not when it is the way back: made by this server itself, or by an owner for somebody who is none. */
    async asks(link: { person: string; by: string | null }) { return (await on(link.person)) && !(link.by === null || (link.by !== link.person && here.one('person', link.person)?.access !== 'owner')) },
    async code(person: string, code: string, from: string) {
      const one = await tries.take(`link ${person}`, from)
      if (one.wait) throw slow(one.wait)
      const how = await taken(person, code, true)
      if (how === 'stopped') throw stopped()
      if (how === 'wrong') throw wrongCode()
      one.right()
    },
    /** The way back was used: the second step is off, written down, and they hear of it. */
    async back(person: string, by?: string | null) {
      if (await secrets.take(`step/${person}`)) {
        await writeBack(person, by ?? '')
        tell(person, say('You came in by a new link, so your second step is off. Turn it on again with your new phone.', 'Bạn vào bằng liên kết mới nên bước hai đã tắt. Hãy bật lại bằng điện thoại mới.'))
      }
    },
    /** Lost phone: an owner turns off somebody's second step, writes it down, and gives them a fresh link to sign in again. One owner never takes off another owner's. */
    async letIn(owner: Person, targetId: string, makeLink: (person: string, by: string) => Promise<{ link: string; until: number }>) {
      if (owner.access !== 'owner' || owner.agent || owner.left) throw new Shut(403, say('Only an owner can let somebody back in.', 'Chỉ chủ mới có thể mở lại quyền đăng nhập cho người khác.'))
      const they = here.one('person', targetId)
      if (!they || they.agent || they.left) throw new Shut(404, say('Nobody here by that name.', 'Không có ai như vậy ở đây.'))
      if (they.access === 'owner') throw new Shut(403, say('An owner can only reset their own second step with the link the server prints.', 'Chủ chỉ có thể tắt bước hai của mình bằng liên kết do máy chủ in ra.'))
      await secrets.take(`step/${they.id}`)
      await doors.others(they.id, '')
      const back = await writeBack(they.id, owner.id), made = await makeLink(they.id, owner.id)
      tell(they.id, say(`${owner.name} turned off your second step and made a link so you can sign in again.`, `${owner.name} đã tắt bước hai của bạn và tạo liên kết để bạn đăng nhập lại.`))
      return { ...made, back }
    },
    async mine(person: string, fresh: boolean): Promise<Way> {
      const word = await read<Word>(`word/${person}`), step = await read<Step>(`step/${person}`), me = here.one('person', person), owner = me?.access === 'owner' && !me.agent && !me.left, required = needsStep(here.one('house', 'house'), me), backs = await backsFor(person, owner)
      return { ...(word ? { name: word.name, since: word.at } : { say: me?.email || (me?.name ?? '').trim().split(/\s+/)[0]!.toLowerCase() }), ...(step?.on ? { step: { since: step.on, left: step.spare.length } } : {}), can: seal.ready, ...(fresh ? { fresh } : {}), ...(required ? { required } : {}), ...(backs.length ? { backs } : {}), ...(owner ? { who: await whoHas() } : {}) }
    },
    /** A new password. The one before it is asked, unless there is none, or they came in by a way back. */
    async choose(me: Person, session: string, fresh: boolean, given: { name: string; word: string; was: string }) {
      if (doors.usesApp()) throw new Shut(403, say('Manage your password in the company app.', 'Hãy đổi mật khẩu trong ứng dụng của công ty.'))
      const had = await read<Word>(`word/${me.id}`), name = given.name.normalize('NFKC').trim().slice(0, 80) || had?.name || me.email || me.name
      if (had && !fresh) await proves(me.id, session, given.was)
      const why = weak(given.word, [name, me.name, me.email.split('@')[0] ?? '', house()])
      if (why) throw new Shut(422, { short: say('At least ten characters. Three words you remember are good.', 'Ít nhất mười ký tự. Ba từ dễ nhớ là đủ tốt.'), long: say('That is too long.', 'Mật khẩu quá dài.'), easy: say('That is among the first anybody tries.', 'Đây là mật khẩu ai cũng thử đầu tiên.'), own: say('That is too close to your name or the business.', 'Quá giống tên bạn hoặc tên công ty.') }[why])
      const word = await keepWord(given.word)
      await turn(async () => {
        const other = await whose(plain(name)); if (other && other.person !== me.id) throw new Shut(409, say('Somebody here signs in with that name.', 'Đã có người dùng tên này.'))
        check(me, session)
        await put(`word/${me.id}`, { name, word, at: Date.now() } satisfies Word); guards.set(me.id, doors.current(me.id))
        const step = await read<Step>(`step/${me.id}`)
        if (step?.wrong) await put(`step/${me.id}`, { ...step, wrong: undefined })
      })
      // Whoever knew the old one is out, wherever they are.
      if (had) { await doors.others(me.id, session); await doors.device.forget(me.id); await changed?.(me.id) }
    },
    /** The key for the app, shown this once. Nothing is asked yet: first a code has to show that the app has it. */
    async begin(me: Person, session: string, was: string) {
      if (!seal.ready) throw new Shut(503, say('This server has no key to keep it safe with. Set SEAL and start it again.', 'Máy chủ chưa có khoá để cất an toàn. Hãy đặt SEAL rồi khởi động lại.'))
      const word = await read<Word>(`word/${me.id}`)
      if (!word) throw new Shut(409, say('Choose a password first.', 'Hãy đặt mật khẩu trước.'))
      if (await on(me.id)) throw new Shut(409, say('It is on already.', 'Bước hai đang bật.'))
      await proves(me.id, session, was)
      const key = newKey()
      const sealed = await seal.shut(`step/${me.id}`, key)
      check(me, session)
      await put(`step/${me.id}`, { key: sealed, used: 0, spare: [] } satisfies Step)
      return { key, address: addressOf(house(), word.name, key) }
    },
    /** Confirm possession before issuing the only readable copy of the recovery set. */
    turnOn: (me: Person, session: string, code: string) => turn(async () => {
      const one = await read<Step>(`step/${me.id}`), go = await tries.take(`code ${session}`, session)
      if (go.wait) throw slow(go.wait)
      if (!one || one.on) throw new Shut(409, say('Begin again.', 'Hãy bắt đầu lại.'))
      const key = await seal.open(`step/${me.id}`, one.key), step = key ? await stepOf(fromText(key), code.replace(/\s/g, ''), 0) : null
      if (step === null) throw wrongCode()
      go.right()
      const { all, kept } = await printed()
      check(me, session)
      await put(`step/${me.id}`, { ...one, on: Date.now(), used: step, spare: kept } satisfies Step)
      await doors.others(me.id, session)
      await changed?.(me.id)
      return all
    }),
    async turnOff(me: Person, session: string, code: string) {
      if (needsStep(here.one('house', 'house'), me)) throw new Shut(403, say('This business asks you to keep the second step on.', 'Công ty yêu cầu bạn giữ bật bước hai.'))
      await showsCode(me.id, session, code); await secrets.take(`step/${me.id}`)
    },
    /** Ten new ones; those before them open nothing any more. */
    async anew(me: Person, session: string, code: string) {
      await showsCode(me.id, session, code)
      const { all, kept } = await printed()
      await turn(async () => { const one = await read<Step>(`step/${me.id}`); if (one?.on) await put(`step/${me.id}`, { ...one, spare: kept }) })
      return all
    },
  }
}
export type Ways = Awaited<ReturnType<typeof openWays>>

const text = (one: unknown, most = 200) => (typeof one === 'string' ? one.slice(0, most) : '')
const said = (value: unknown, lines: [string, string][] = []) => { const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); for (const [name, one] of lines) headers.append(name, one); return new Response(JSON.stringify(value), { headers }) }
/** What a page asks of all this. Null: that is not asked here. */
export function waysApi(ways: Ways, doors: Doors, /** They typed it just now: that counts for a while. */ came: (request: Request, cookie: string) => Promise<void> = async () => {}, makeLink?: (person: string, by: string) => Promise<{ link: string; until: number }>) {
  return {
    /** Nobody has to be signed in for this one. */
    async enter(request: Request, given: Record<string, unknown>, from: string): Promise<Response> {
      const who = await ways.enter({ name: text(given.name), word: text(given.word, 1_000), code: text(given.code, 40) }, request, from)
      if ('code' in who) return said({ code: true })
      const { cookie } = await doors.enter(who.person, request); await came(request, cookie)
      return said({ who: who.person }, [['set-cookie', cookie], ['set-cookie', await doors.device.keep(request, who.person)]])
    },
    async mine(request: Request, path: string, me: Person, session: string, body: () => Promise<Record<string, unknown>>): Promise<Response | null> {
      const fresh = () => doors.cameBack(request)
      if (request.method === 'GET' && !path) return said(await ways.mine(me.id, await fresh()))
      if (request.method !== 'POST') return null
      const given = await body(), code = text(given.code, 40), was = text(given.was, 1_000)
      switch (path) {
        case '/word': await ways.choose(me, session, await fresh(), { name: text(given.name), word: text(given.word, 1_000), was }); return said(await ways.mine(me.id, false), [['set-cookie', await doors.device.keep(request, me.id)]])
        case '/step': return said(await ways.begin(me, session, was))
        case '/step/on': return said({ codes: await ways.turnOn(me, session, code) })
        case '/step/off': await ways.turnOff(me, session, code); return said(await ways.mine(me.id, false))
        case '/step/codes': return said({ codes: await ways.anew(me, session, code) })
        case '/let-in': return makeLink ? said(await ways.letIn(me, text(given.person, 80), makeLink)) : null
        default: return null
      }
    },
  }
}
