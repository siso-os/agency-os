// origin: a partner's rules, taken over as code and set on the box. The one door before every model. What is asked goes out with stand-ins for whoever is in
// it and comes back with their names; what an agent reads over MCP is told the same way, and what it asks for is put back before it is done. Kept is how
// much was hidden, never what. `test/workspace-masks.test.ts` fails when a file reaches a model another way.
import { providerById } from '@siso-blocks/loop'
import { toolFigures } from '../agents/figures.ts'
import type { Box } from '../base/box.ts'
import type { Doc, Lang, Source } from '../base/model.ts'
import { noAiInChain } from '../base/seen.ts'
import { incoming } from '../server/foundation.ts'
import type { Keep } from '../server/sql.ts'
import type { Vault } from '../server/vault.ts'
import { accountsIn, hideAccounts, HIDDEN, saysHidden, SHUT } from './accounts.ts'
import { knownIn } from './book.ts'
import { ownOf } from './own.ts'
import { lentTo } from './kept.ts'
import { formerOf, type Log } from './former.ts'
import { leftOf, toldIn, type Were } from './left.ts'
import { Masks, withMore, type Masked } from './mask.ts'
import { added, HIDES, type Hidden, type Hides, type Many, type Masking } from './names.ts'

/** A model as the server is given one. It takes words only this folder can make. */
export type Model = (question: Masked, found: { title: Masked; words: Masked; href: Masked }[]) => AsyncIterable<string>
export interface SpeechRequest { doc: Doc; bytes: Uint8Array; fileName: string; mime: string; lang: Lang }
export type SpeechResult = { status: 'done'; text: string } | { status: 'failed' } | null
type Found = Parameters<NonNullable<Source['ask']>>[1]
const DAY = 86_400_000, IDLE = DAY / 2, MANY_TALKS = 400, FULL = 6_000, KEPT = 30, HOW = 'masks/how', COUNTS = 'masks/many'
const TOLD = ' Names, phones, e-mails, addresses and account numbers of people stand here as stand-ins like [NAME_7QK2]; [NAME_7QK2.1] is the first and .2 the last half of that name. Use one exactly as it is written wherever you mean that person: here it is put back into the real words, also in what you write. Never guess what is behind one.'
const LOST = (one: string) => `${one} is a stand-in from an earlier talk and is nobody's any more. Read it again here and use the stand-in you find there. Nothing was done.`
const UNTOLD = `${HIDDEN} and ${SHUT} stand for what an app is not told, so nothing can be written with them. Leave that part out, or ask the person to write it. Nothing was done.`
const CHANGED = 'The records changed while this was being read, so it cannot be told. What you asked to be done was done. Read it again in a minute.'
/** The end of what came so far that may still become a stand-in. */
export const OPEN_END = /(?:\[[A-Z_0-9.]{0,13}|\b[A-Z]{1,6}(?:_[0-9A-Z]{0,4}(?:\.\d?)?)?)$/

/** Masks string values inside any JSON value without ever rewriting object keys. */
function hideJsonValue(val: unknown, hide: (one: string) => string): unknown {
  if (typeof val === 'string') return hide(val)
  if (Array.isArray(val)) return val.map((each) => hideJsonValue(each, hide))
  if (val && typeof val === 'object') return Object.fromEntries(Object.entries(val).map(([key, each]) => [key, hideJsonValue(each, hide)]))
  return val
}

/** Masks string values inside JSON text without ever rewriting JSON object keys; plain text is masked directly. */
function hideJsonText(raw: string, hide: (one: string) => string): string {
  const trimmed = raw.trimStart()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return hide(raw)
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return hide(raw) }
  return JSON.stringify(hideJsonValue(parsed, hide))
}

/** Sets as one, without another copy of what may be every account of a large business. */
const oneOf = (...all: (Pick<Set<string>, 'has'> & Iterable<string>)[]): Pick<Set<string>, 'has'> & Iterable<string> => ({ has: (one) => all.some((each) => each.has(one)), *[Symbol.iterator]() { for (const each of all) yield* each } })
interface How { open: Hides[]; answers: boolean }
export async function openDoor({ keep, box, model, resolveModel, hasModel, vault, zeroEgress, fetch: fetchFn, now = Date.now, pick, log }: { keep: { secrets: Pick<Keep['secrets'], 'get' | 'put'> & Partial<Keep['secrets']> } & Partial<Pick<Keep, 'beside'>>; box: Pick<Box, 'all' | 'one' | 'leaving'>; model?: Model; resolveModel?: () => Promise<Model | null>; hasModel?: () => boolean; vault?: Pick<Vault, 'get'>; zeroEgress?: () => boolean; fetch?: typeof fetch; now?: () => number; pick?: () => number; /** What was another way before: whoever was called something else then is hidden by it for good. */ log?: Log }) {
  const read = async <T>(key: string, none: T): Promise<T> => { try { return JSON.parse((await keep.secrets.get(key)) ?? '') as T } catch { return none } }
  let how: How = { open: [], answers: false, ...(await read<Partial<How>>(HOW, {})) }, days = await read<Record<string, Record<string, { many: Many; at: number }>>>(COUNTS, {}), saving: Promise<unknown> = Promise.resolve()
  const talks = new Map<string, { masks: Masks; at: number }>()
  /** One talk is one agent, one person or one stranger, until nothing was said for half a day. */
  function talk(id: string): Masks {
    const at = now(); for (const [key, one] of talks) if (at - one.at > IDLE) talks.delete(key)
    let one = talks.get(id); if (!one || one.masks.size > FULL) one = { masks: new Masks(pick), at }
    one.at = at; talks.delete(id); talks.set(id, one); if (talks.size > MANY_TALKS) talks.delete(talks.keys().next().value!)
    return one.masks
  }
  async function count(who: string, many: Many) {
    if (!Object.keys(many).length) return
    const day = new Date(now()).toISOString().slice(0, 10), mine = (days[day] ??= {}), had = mine[who]
    mine[who] = { many: added(had?.many ?? {}, many), at: now() }
    const from = new Date(now() - KEPT * DAY).toISOString().slice(0, 10); days = Object.fromEntries(Object.entries(days).filter(([each]) => each > from))
    const next = saving.catch(() => {}).then(() => keep.secrets.put(COUNTS, JSON.stringify(days))); saving = next; await next
  }
  const former = formerOf({ box, log }), left = leftOf(box, () => Date.now(), former.changed)
  /** Whom the business knows as it stands now, and whoever left it since `begun`, when what is told was not yet written. The kept book is brought up first, a bit at a
   *  time. From here to the last word that is hidden nothing is waited for, so nobody is written down in between. When it cannot be read at all this throws,
   *  and nothing is told. */
  async function knownSince(begun: number, answer?: object) {
    const book = lentTo(box)?.book
    // A save that is on the disk is heard of in the same turn: one more, for a book that did not come to rest.
    // It may say nothing even so: when it took too long, or somebody saves all the time. That is no refusal: `knownIn` then reads every record afresh, as
    // it was done before there was a book. That holds others up for a moment, and it leaves nobody out.
    if (book) { await book.ready(); if (!book.known()) await new Promise<void>((done) => { setImmediate(done) }) }
    await former.ready()
    const gone = left.since(begun), then = answer && toldIn(answer)
    return { known: withMore(former.size ? withMore(knownIn(box), former.known()) : knownIn(box), [...gone.known, ...(then ? [then.known] : [])]), own: ownOf(box), accounts: [...gone.accounts, ...(then?.accounts ?? [])], unsure: gone.unsure }
  }
  const knownNow = async (begun: number) => { const { known, unsure, own } = await knownSince(begun); if (unsure) throw new Error(CHANGED); return { known, own } }
  const available = () => Boolean(model || hasModel?.())
  function said(): Masking {
    const by = new Map<string, Hidden>(), from = new Date(now() - KEPT * DAY).toISOString().slice(0, 10)
    for (const [day, each] of Object.entries(days)) if (day > from) for (const [who, { many, at }] of Object.entries(each)) { const had = by.get(who); by.set(who, { who, many: added(had?.many ?? {}, many), at: Math.max(had?.at ?? 0, at) }) }
    const all = [...by.values()].sort((a, z) => z.at - a.at)
    const can = available()
    return { open: how.open, answers: how.answers && can, can, by: all, all: all.reduce<Many>((sum, one) => added(sum, one.many), {}) }
  }
  return {
    get can() { return available() }, answers: () => how.answers && available(), said,
    async set(given: { open?: unknown; answers?: unknown }): Promise<Masking> {
      how = { open: Array.isArray(given.open) ? HIDES.filter((one) => (given.open as unknown[]).includes(one)) : how.open, answers: typeof given.answers === 'boolean' ? given.answers : how.answers }
      await keep.secrets.put(HOW, JSON.stringify(how)); return said()
    },
    /** A question, a few words of the answer at a time. `who` is counted, `id` is the talk. What went wrong is said without a word of what was asked.
     *  `shown`: what was found stands on a page anybody can read, so no colour of a chair is taken for somebody's surname. The question is hidden all the same. */
    async *ask({ who, id, shown }: { who: string; id: string; shown?: boolean }, question: string, found: Found): AsyncIterable<string> {
      const begun = Date.now(), live = model ?? (await resolveModel?.())
      if (!live) return
      const masks = talk(`${who} ${id}`), { open } = how, came = [], over = left.begin(begun)
      let asks: Masked, out: { title: Masked; words: Masked; href: Masked }[]
      try {
        for (const one of found) came.push({ title: await incoming(keep, one.title), words: await incoming(keep, one.words), href: await incoming(keep, one.href) })
        const asked = await incoming(keep, question), { known, own } = await knownNow(begun), told = { open: shown ? [...HIDES] : open, own }
        out = came.map((one) => ({ title: masks.hide(one.title, known, told), words: masks.hide(one.words, known, told), href: masks.hide(one.href, known, told) }))
        asks = masks.hide(asked, known, { open, free: true, own })
      } finally { over() }
      await count(who, masks.counted())
      let held = ''
      try {
        for await (const more of live(asks, out)) { held += more; const end = OPEN_END.exec(held)?.index ?? held.length; if (end) { yield masks.show(held.slice(0, end)); held = held.slice(end) } }
      } catch (error) { const { name, status } = error as { name?: unknown; status?: unknown }; throw new Error(`The model did not answer (${[name, status].filter((one) => typeof one === 'number' || (typeof one === 'string' && /^\w{1,40}$/.test(one))).join(' ') || 'no reason'}).`) }
      if (held) yield masks.show(held)
    },
    /** Hides personal details in words handed to an agent's own model, sharing the agent's stand-in table. */
    async agentHide(who: string, text: string, free = true): Promise<string> {
      const begun = Date.now(), over = left.begin(begun), masks = talk(`agent ${who}`); let out: string
      try { const came = await incoming(keep, text), { known, own } = await knownNow(begun); out = masks.hide(came, known, { open: how.open, free, own }) } finally { over() }
      await count(who, masks.counted())
      return out
    },
    /** Puts real names back into words an agent's own model wrote, using the same stand-in table. */
    agentShow(who: string, text: string): string {
      return talk(`agent ${who}`).show(text)
    },
    /** Records are erased by `does`: an answer that is on its way may still say what they said, and is told without it. */
    erase: <T>(ids: Iterable<string>, were: Were, does: () => T): T => { talks.clear(); former.gone(ids, were); return left.erase(were, does) },
    /** The single guarded door for opt-in audio transcription (reuses the loop provider registry; refuses on ZERO_EGRESS, off switch, or noAi). */
    async transcribeAudio(req: SpeechRequest): Promise<SpeechResult> {
      if (box.one('house', 'house')?.knowledgeAiSpeech !== true) return null
      if (zeroEgress ? zeroEgress() : process.env.ZERO_EGRESS === '1') return null
      const cur = box.one('doc', req.doc.id)
      if (!cur || cur.bin || req.doc.bin || noAiInChain((of, id) => box.one(of, id), req.doc) || noAiInChain((of, id) => box.one(of, id), cur)) return null
      const key = (await vault?.get('ai-openai'))?.key?.trim()
      const base = providerById('openai')?.baseUrl
      if (!key || !base) return null
      try {
        const form = new FormData()
        form.append('file', new Blob([req.bytes as BlobPart], { type: req.mime || 'audio/webm' }), req.fileName || 'recording.webm')
        form.append('model', 'whisper-1')
        form.append('language', req.lang === 'vi' ? 'vi' : 'en')
        const res = await (fetchFn ?? fetch)(`${base}/audio/transcriptions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(60_000),
        })
        if (!res.ok) return { status: 'failed' }
        const data = await res.json() as { text?: string }
        const text = (data.text ?? '').trim()
        return text ? { status: 'done', text } : { status: 'failed' }
      } catch {
        return { status: 'failed' }
      }
    },
    /** What an erased record said is held no longer than needed. */
    get holds() { return left.held },
    /** One call of an agent: with the real words in it, and how its answer is told. */
    async agent(who: string, request: Request, /** Somebody's own app, and no agent of the house: it is told no account number, whatever the house opened. */ app = false): Promise<{ request: Request; asked: unknown; lost?: Response; told(answer: Response): Promise<Response> }> {
      const begun = Date.now(), words = await request.text(), masks = talk(`agent ${who}`)
      let asked: unknown = null; try { asked = JSON.parse(words) } catch { /* the tools say so */ }
      const call = asked as { id?: unknown; method?: unknown; params?: { arguments?: unknown; name?: string } } | null, given = call && typeof call === 'object' ? call.params?.arguments : undefined, back = given ? masks.showAll(given) : undefined
      if (back) asked = { ...call, params: { ...call!.params, arguments: back.value } }
      const lost = back?.lost && call!.method === 'tools/call' ? Response.json({ jsonrpc: '2.0', id: call!.id, result: { content: [{ type: 'text', text: LOST(back.lost) }], isError: true } }, { headers: { 'cache-control': 'no-store' } })
        : app && given && saysHidden(given) && call!.method === 'tools/call' ? Response.json({ jsonrpc: '2.0', id: call!.id, result: { content: [{ type: 'text', text: UNTOLD }], isError: true } }, { headers: { 'cache-control': 'no-store' } }) : undefined
      const heads = new Headers(request.headers), over = lost ? () => {} : left.begin(begun); heads.delete('content-length')
      async function toldOf(answer: Response): Promise<Response> {
        const text = await answer.clone().text(); let body: { result?: { structuredContent?: unknown; content?: { type: string; text: string }[]; instructions?: string }; error?: { message?: string } }
        try { body = JSON.parse(text) } catch { return answer }
        for (const one of body.result?.content ?? []) if (typeof one.text === 'string') one.text = await incoming(keep, one.text)
        // Every tool result may carry free-text notes (bill.note, order, doc, room, thread, job, look) where unlisted names and addresses appear.
        const free = true
        const { known, accounts: also, unsure, own } = await knownSince(begun, answer), { open } = how, { result, error } = body, all = app ? accountsIn(box) : undefined, accounts = all && { ...all, numbers: oneOf(all.numbers, former.accounts(), new Set(also)) }, hide = (one: string) => masks.hide(accounts ? hideAccounts(one, accounts) : one, known, { open, own, free })
        if (unsure) { if (result?.content) result.content = [{ type: 'text', text: CHANGED }]; if (error?.message) error.message = CHANGED }
        const figures = toolFigures(box, who, call?.params?.name ?? '')
        if (result?.structuredContent !== undefined) result.structuredContent = hideJsonValue(figures.filter(result.structuredContent), hide)
        if (result?.content) result.content = result.content.map((one) => (typeof one.text === 'string' ? { ...one, text: hideJsonText(figures.text(one.text), hide) } : one))
        if (result?.instructions && open.length < HIDES.length) result.instructions += TOLD
        if (result?.instructions && app) result.instructions += ` Account numbers and the links customers open are not told to an app: they stand here as ${HIDDEN} and ${SHUT}.`
        if (error?.message) error.message = hide(error.message)
        await count(who, masks.counted())
        const headers = new Headers(answer.headers); headers.delete('content-length')
        return Response.json(body, { status: answer.status, headers })
      }
      return {
        request: new Request(request.url, { method: 'POST', headers: heads, body: back ? JSON.stringify(asked) : words }), asked, ...(lost ? { lost } : {}),
        async told(answer) { try { return await toldOf(answer) } finally { over() } },
      }
    },
  }
}
export type Door = Awaited<ReturnType<typeof openDoor>>
