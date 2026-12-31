// origin: a partner's rules, taken over as code and set on the box. The door a bank knocks at by itself, `/in/bank/<id>`: too much is not read, the signature is
// checked before the words are, and what is new lands beside the lines of the files, once. It books nothing on its own but what the house let it.
import type { Box } from '../base/box.ts'
import { newId, type Account, type Entry, type Statement } from '../base/model.ts'
import { settleFeed, linesOf, withReferences, worldOf } from '../bank/books.ts'
import { checkSign, isOf, landing, LEAST_SECRET, MOST_BODY, nameOfLine, quietFor, readKnock, sign, tryBody, type Feeding, type FeedKind, type Knock, type NoFeed, type Tried } from '../bank/feed.ts'
import { slowed } from '../wires/web.ts'
import { dayKey } from '../fields/values.ts'
import type { Seal } from './seal.ts'
import type { Keep } from './sql.ts'
import type { Raising } from './watch.ts'

interface Kept { id: string; account: string; kind: FeedKind; by: string; at: number; key: string; came: number[]; many: number; wrong?: Feeding['wrong'] }
const AT = 'bank/feed/', REMEMBERS = 60, ID = /^[\w-]{22,40}$/
const letters = (n: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
interface Room { bankRegion?: Pick<import('../bank/region.ts').BankRegion, 'binOfGateway' | 'currency'>; keep: Pick<Keep, 'secrets'>; box: Box; seal: Seal; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; say: (en: string, vi: string) => string; now?: () => number }

export async function openBankFeeds({ bankRegion, keep: { secrets }, box, seal, inTurn, body, say, now = Date.now }: Room) {
  const all = new Map<string, Kept>(), often = slowed(600, 60_000), wrongs = slowed(60, 600_000); let saving: Promise<unknown> = Promise.resolve()
  for (const [key, text] of await secrets.list(AT)) { try { const one = JSON.parse(text) as Kept; all.set(one.id, one) } catch { console.error(`A bank feed could not be read: ${key.slice(AT.length)}`) } }
  const save = (one: Kept) => { const next = saving.catch(() => {}).then(() => (all.has(one.id) ? secrets.put(AT + one.id, JSON.stringify(one)) : undefined)); saving = next; return next }
  const shown = ({ id, account, kind, by, at, came, many, wrong }: Kept): Feeding => { const last = came.at(-1), quiet = quietFor(came, now()); return { id, account, kind, path: `/in/bank/${id}`, by, at, many, ...(last ? { last } : {}), ...(wrong ? { wrong } : {}), ...(quiet ? { quiet } : {}) } }
  const refused = async (one: Kept, why: NoFeed) => { const had = one.wrong; one.wrong = { at: now(), why, times: (had?.why === why ? had.times : 0) + 1 }; if (!had || had.why !== why || now() - had.at > 60_000) await save(one) }
  const accountOf = (one: Kept) => box.one('account', one.account)

  /** Written beside the others in one step: the lines, and the paper of that day they stand on. */
  function write(one: Kept, account: Account, knock: Knock): Entry[] {
    const format = new Map(box.all('statement').map((each) => [each.id, each.format])), there = linesOf(box, account.id), byId = new Map(there.map((each) => [each.id, each])), at = now(), { fresh, claims, known } = landing(knock.lines, there, (id) => format.get(byId.get(id)!.statement) ?? 'lines')
    const id = `feed-${one.id.slice(0, 12)}-${dayKey(at)}`, had = box.one('statement', id), days = [...fresh.map((each) => each.on), ...(had ? [had.from, had.until] : [])].sort(), first = Math.max(-1, ...there.map((each) => each.n)) + 1
    const { closes } = knock, stands = closes && !(had?.closes && had.closes.on > closes.on) ? closes : had?.closes, news = !!closes && !(had?.closes?.on === closes.on && had.closes.cents === closes.cents) && !box.all('statement').some((each) => each.account === account.id && each.closes?.on === closes.on && each.closes.cents === closes.cents)
    const world = worldOf(box)
    const made = fresh.map(({ nth, ...line }, n): Entry => withReferences({ id: newId(), account: account.id, statement: id, n: first + n, ...line, fed: nameOfLine({ nth, ...line }), by: one.by, at }, world, account.currency))
    if (!made.length && !claims.length && !news) return []
    box.quietly(() => {
      if (made.length || news) box.put('statement', { ...(had ?? { id, account: account.id, name: say('By itself', 'Tự về'), format: 'feed', by: one.by, at }), from: days[0] ?? closes!.on, until: days.at(-1) ?? closes!.on, ...(stands ? { closes: stands } : {}), many: (had?.many ?? 0) + made.length, twice: (had?.twice ?? 0) + known } satisfies Statement)
      for (const each of made) box.put('entry', each)
      for (const { id: entry, ...identity } of claims) box.patch('entry', entry, identity)
    })
    return made
  }
  /** One message, whoever brings it. A line to try it with goes the same way to the end and is not written down. */
  async function take(one: Kept, headers: Pick<Headers, 'get'>, raw: Uint8Array): Promise<{ why: NoFeed } | { why?: undefined; many: number; knock: Knock }> {
    const no = async (why: NoFeed) => { await refused(one, why); return { why } }, key = await seal.open(AT + one.id, one.key), account = accountOf(one)
    if (!key) return no('off')
    const bad = await checkSign(one.kind, key, headers, raw, now()); if (bad) return no(bad)
    if (!account) return no('off')
    const knock = readKnock(one.kind, raw, account.currency, true, bankRegion); if (typeof knock === 'string') return no(knock)
    if (knock.bankBin && account.bankBin && account.bankBin !== knock.bankBin) return no('gateway')
    if (!isOf(account, knock.account)) return no('account')
    if (knock.test) return { many: 0, knock }
    const many = await inTurn(async () => {
      const still = accountOf(one); if (!still || (knock.bankBin && still.bankBin && still.bankBin !== knock.bankBin) || !isOf(still, knock.account) || still.currency !== account.currency || !all.has(one.id)) return -1
      const made = write(one, still, knock), saved = await box.settled(); if (saved.state === 'refused') throw new Error(`From the bank, not kept: ${saved.why}`)
      await settleFeed(box, still, made, now())
      return made.length
    })
    if (many < 0) return no('off')
    one.came = [...one.came, now()].slice(-REMEMBERS); one.many += many; delete one.wrong; await save(one)
    return { many, knock }
  }
  const answer = (status: number, said: object = {}, more: Record<string, string> = {}) => new Response(JSON.stringify(said), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...more } })
  return {
    /** It says as little as it can: only somebody with the key hears what was wrong. */
    async door(request: Request, id: string, from: string): Promise<Response> {
      if (request.method !== 'POST') return answer(405, {}, { allow: 'POST' })
      if (often(from)) return answer(429, {}, { 'retry-after': '60' })
      const one = ID.test(id) ? all.get(id) : undefined; if (!one) return answer(404)
      const raw = await body(request, MOST_BODY); if (!raw) return answer(413)
      const did = await take(one, request.headers, raw)
      if (did.why === 'sign' || did.why === 'late') return wrongs(from) ? answer(429, {}, { 'retry-after': '600' }) : answer(401)
      if (did.why) return answer(did.why === 'off' ? 409 : 422, { success: false, why: did.why })
      return answer(201, { success: true, new: did.many })
    },
    list: () => ({ ready: seal.ready, all: [...all.values()].filter(accountOf).sort((a, z) => a.at - z.at).map(shown) }),
    /** One door for one account: a new one takes the place of the old, whose key opens nothing from then on. The key is shown this once. */
    async make(account: string, kind: FeedKind, by: string, own?: string): Promise<{ feed: Feeding; key: string } | 'none' | 'short' | 'sealed'> {
      if (!seal.ready) return 'sealed'
      if (!box.one('account', account)) return 'none'
      const key = own?.trim() || letters(32); if (key.length < LEAST_SECRET || key.length > 200 || /[^\x21-\x7e]/.test(key)) return 'short'
      const id = letters(18), had = [...all.values()].filter((one) => one.account === account), one: Kept = { id, account, kind, by, at: now(), key: await seal.shut(AT + id, key), came: [], many: 0 }
      all.set(id, one); await save(one)
      for (const each of had) { all.delete(each.id); await secrets.take(AT + each.id) }
      return { feed: shown(one), key }
    },
    async end(id: string) { all.delete(id); await saving.catch(() => {}); await secrets.take(AT + id) },
    async try(id: string): Promise<Tried | null> {
      const one = all.get(id), account = one && accountOf(one), key = one && await seal.open(AT + id, one.key); if (!one || !account) return null; if (!key) return { ok: false, why: 'off' }
      const raw = new TextEncoder().encode(tryBody(one.kind, account, dayKey(now()))), had = one.wrong, did = await take(one, new Headers(await sign(one.kind, key, raw, now())), raw)
      if (did.why) { if (had) one.wrong = had; else delete one.wrong; await save(one); return { ok: false, why: did.why } }
      const [line] = did.knock.lines; return { ok: true, ...(line ? { line: { on: line.on, cents: line.cents, words: line.words } } : {}) }
    },
    /** For the warnings: which of them have said nothing for longer than they ever did. */
    quiet(at: number): Map<string, Raising> {
      const found = new Map<string, Raising>()
      for (const one of all.values()) { const account = accountOf(one), long = quietFor(one.came, at); if (account && long) found.set(`feed.${one.id}`, { kind: 'arrive', name: [`The bank: ${account.name}`, `Ngân hàng: ${account.name}`], page: 'money/bank/feed', since: one.came.at(-1)!, line: ['No line came by itself for longer than ever before', 'Lâu hơn mọi khi chưa có dòng nào tự về'] }) }
      return found
    },
  }
}
