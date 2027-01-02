// origin: siso build. The tools over MCP, so Claude, ChatGPT, Codex, Cursor or an agent of your own works in the business. One POST, one
// answer, nothing remembered between them: revision 2026-07-28, and the older ones that begin with `initialize`. No package needed.
import { FENCE } from '../base/theirs.ts'
import { plain } from './names.ts'
import { TooMuch } from '../base/bites.ts'
import { brief as briefly, moment, shortOf, stamp } from './tools.ts'
import { dayStart } from '../base/words.ts'
import { standingAt } from '../then/stretch.ts'
import { daysOn } from '../base/clock.ts'
import { nameOf } from '../base/links.ts'
import { momentsOf } from '../tables/past.ts'
import { READY } from '../ready/list.ts'
import { openKept } from '../ready/open.ts'
import { readSite } from '../website/said.ts'
import type { Box } from '../base/box.ts'
import { act, ALL, usually, type Sight } from './deeds.ts'
import { leashOf } from './may.ts'
import { isOn } from '../own/block.ts'
import { saidBy, saidThen, tells, together, type Were } from '../masks/left.ts'
import type { App, OwnAiRules } from '../apps/names.ts'
export type { App, OwnAiRules }
import { ownAiHands } from './own-ai-tools.ts'

const NEW = '2026-07-28', OLD = ['2025-11-25', '2025-06-18', '2025-03-26'], KEY = 'io.modelcontextprotocol'
const HOW = 'This is the operating system of a business. Call look first: it says who you are here, what waits for you and what everything is called. Read figures with rows. What you change is seen by people, and some of it waits for their yes. In a job, say how it goes with report. On other tool calls put the job ID and the turn from report in params.work as {job, lease}. Send the same key as once and a thing is done once, however often it is sent. ' + FENCE
interface Ask { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
const TITLES: Record<string, string> = { deputy_product_edit: 'Deputy product edit', deputy_supply: 'Deputy supply actions', matches: 'Wrong matches', look: 'The business at a glance', find: 'Search', whose_yes: 'Who has to agree', open: 'Open', rows: 'Read a table', market: 'Marketing', record_post_links: 'Record post links', undo_post_link: 'Undo post link', post_links_report: 'Post links report', put_rows: 'Write rows', write_page: 'Write a page', say: 'Say something', plan: 'Calendar', bill: 'Invoice or bill', bank: 'The bank', slip: 'Goods moved', send_paper: 'Send a paper', automate: 'Automation', give_job: 'Give a job', stores: 'Stores of our clients', account: 'An account, for a job', report: 'How a job goes', tick: 'Checklist', remove: 'Take away', undo: 'Take back', screen: 'Make a screen' }
/** That nothing else goes in, a tool says itself to whoever tries, with what they may have meant (`amiss`): written out for every thing in
 *  every list it is a page of the same words. */
const brief = (one: unknown): unknown => (Array.isArray(one) ? one.map(brief) : one && typeof one === 'object' ? Object.fromEntries(Object.entries(one).flatMap(([key, value]) => (key === 'additionalProperties' ? [] : [[key, brief(value)]]))) : one)
/** The same for every agent, and always in the same order, so a model's cache holds. A hint that says what it says when left out is left out. */
export const LIST = ALL.map(({ name, about, takes, writes }) => ({ name, title: TITLES[name], description: about, inputSchema: brief(takes) as typeof takes, annotations: writes ? { destructiveHint: name === 'remove', openWorldHint: false } : { readOnlyHint: true, openWorldHint: false } }))

export interface Said { status: number; body?: unknown; /** Which deed it became. */ deed?: string }
/** What a business is told of: a tool of a block that is off here is left out, so nobody pays to read it. */
const BLOCK = new Map(ALL.flatMap((one) => (one.block ? [[one.name, one.block] as const] : [])))
export const listFor = (box: Pick<Box, 'one'>, all: readonly (typeof LIST)[number][] = LIST) => { const house = box.one('house', 'house'); return all.filter((one) => { const block = BLOCK.get(one.name); return !block || (!!house && isOn(house, block)) }) }
const READS = LIST.filter((one) => one.annotations.readOnlyHint)
/** Does this ask for something to be done, and not only to be read? */
const writes = (message: unknown): boolean => { const { method, params } = (message ?? {}) as Ask; return method === 'tools/call' && !!ALL.find((one) => one.name === params?.name)?.writes }
/** So many letters at most come back from one question, whatever tool it was. */
const MOST_TOLD = 400_000
export function speak(message: unknown, box: Box, who: string, sees: Sight = usually, app?: App): Said {
  const ask = message as Ask, { id, method = '', params = {} } = ask ?? {}, meta = (params._meta ?? {}) as Record<string, unknown>, asked = meta[`${KEY}/protocolVersion`], modern = typeof asked === 'string'
  const name = box.one('house', 'house')?.name ?? 'Business', me = { name: 'business-os', title: name, version: '1.0.0' }
  const say = (result: Record<string, unknown>): Said => ({ status: 200, body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { [`${KEY}/serverInfo`]: me } } : result } })
  const no = (code: number, words: string, status = 200, data?: unknown): Said => ({ status, body: { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code, message: words, ...(data ? { data } : {}) } } })
  if (!ask || typeof ask !== 'object' || Array.isArray(ask) || ask.jsonrpc !== '2.0' || typeof method !== 'string' || !method) return no(-32600, 'Send one JSON-RPC 2.0 request.', 400)
  if (id === undefined || id === null) return { status: 202 }
  if (modern && asked !== NEW) return no(-32022, 'Unsupported protocol version', 400, { supported: [NEW, ...OLD], requested: asked })
  switch (method) {
    case 'initialize': { const wanted = String(params.protocolVersion ?? ''); return say({ protocolVersion: OLD.includes(wanted) ? wanted : OLD[0], capabilities: { tools: {} }, serverInfo: me, instructions: HOW }) }
    case 'server/discover': return say({ supportedVersions: [NEW, ...OLD], capabilities: { tools: {} }, instructions: HOW, ttlMs: 3_600_000, cacheScope: 'public' })
    case 'ping': return say({})
    case 'tools/list': return say({ tools: listFor(box, app?.reads ? READS : LIST), ...(modern ? { ttlMs: 3_600_000, cacheScope: app ? 'private' : 'public' } : {}) })
    case 'tools/call': {
      if (typeof params.name !== 'string') return no(-32602, 'Say which tool.')
      if (!ALL.some((one) => one.name === params.name)) return no(-32602, `Unknown tool: ${params.name}`)
      const told = act(box, who, params.name, params.arguments, sees, app, params.work)
      const deed = told.deed && !told.wrong ? box.one('deed', told.deed) : undefined
      return { ...say({ ...(deed ? { structuredContent: { deedId: deed.id, jobId: deed.job } } : {}), content: [{ type: 'text', text: told.text.length > MOST_TOLD ? `${told.text.slice(0, MOST_TOLD)}\n\nThe rest is left out. ${new TooMuch().message}` : told.text }], ...(told.wrong ? { isError: true } : {}) }), ...(told.deed ? { deed: told.deed } : {}) }
    }
    default: return no(-32601, `Method not found: ${method}`, modern ? 404 : 200)
  }
}
/** What happened to the row that is opened: the only thing here that is not in the workspace itself and has to be asked for. */
async function pastTold(message: unknown, box: Box): Promise<{ words: string; were?: Were }> {
  const { name, arguments: given } = ((message as Ask | null)?.params ?? {}) as { name?: unknown; arguments?: { what?: unknown } }, id = name === 'open' && /^row\/(.+)$/.exec(String(given?.what ?? ''))?.[1], row = id ? box.one('row', id) : undefined, table = row && box.one('table', row.table)
  if (!row || !table) return { words: '' }
  const nameIt = nameOf(box), some = momentsOf(table, await box.source.steps?.(row.id).catch(() => []) ?? []).slice(0, 12)
  // Who they were called before is nobody's name any more, and it is told here.
  const were = together(some.flatMap((one) => one.bits.flatMap(({ field, was, now }) => [was, now].map((value) => saidBy('row', { ...row, values: { [field.id]: value } } as typeof row, box)))))
  return { were, words: some.length ? `\n\n## What happened\n${some.map((one) => `- ${stamp(one.at)} ${nameIt('person', one.by)}: ${[one.how ? { made: 'made it', binned: 'threw it away', back: 'took it out of the bin', wrote: 'wrote in it' }[one.how] : '', ...one.bits.map(({ field, was, now, moved }) => { const as = (value: unknown) => briefly(plain(box, table, { ...row, values: { ...row.values, [field.id]: value } }, field), 60) || 'empty'; return moved ? `${field.name} ${as(now)}` : `${field.name} from ${as(was)} to ${as(now)}` })].filter(Boolean).join(', ')}`).join('\n')}` : '' }
}
/** Its own deeds, as far as they are told here: what stood in them then may be nobody's name by now, and who has it hidden has to know. */
function deedsTold(message: unknown, box: Box, who: string): Were | undefined {
  const { name, arguments: given } = ((message as Ask | null)?.params ?? {}) as { name?: unknown; arguments?: { what?: unknown; once?: unknown } }, id = name === 'open' ? /^deed\/([\w-]+)/.exec(String(given?.what ?? ''))?.[1] : undefined, day = Date.now() - 86_400_000
  const some = id ? [box.one('deed', id)] : name === 'look' ? box.all('deed').filter((one) => one.state === 'asks' || (one.said && one.said.at > day)) : typeof given?.once === 'string' ? box.all('deed').filter((one) => one.once === given.once) : []
  const all = some.flatMap((one) => (one?.by === who ? one.changes.flatMap(({ of, item, was, now }) => [was, now].flatMap((side) => (side ? [saidBy(of, { ...box.one(of, item), ...side } as never, box)] : []))) : []))
  return all.length ? together(all) : undefined
}
const added = (body: object, words: string) => { const { result } = body as { result?: { isError?: boolean; content?: { type: string; text: string }[] } }; return result?.isError || !result?.content?.[0] ? body : { ...body, result: { ...result, content: [{ ...result.content[0], text: result.content[0].text + words }] } } }
/** What a business's own blocks have for an agent, found and opened with the same two tools (`server/own.ts`). */
export interface More { find(words: string): Promise<string>; open(at: string): Promise<string | null> }
async function fromBlocks(message: unknown, blocks: More[]): Promise<{ also?: string; instead?: string }> {
  const { name, arguments: given } = ((message as Ask | null)?.params ?? {}) as { name?: unknown; arguments?: { words?: unknown; what?: unknown } }
  // A block that does not answer takes nothing away from what is found here.
  if (name === 'find' && typeof given?.words === 'string' && given.words.trim()) { const words = given.words; return { also: (await Promise.all(blocks.map((one) => one.find(words).catch(() => '')))).join('') } }
  if (name === 'open' && typeof given?.what === 'string') for (const one of blocks) { const said = await one.open(given.what.trim()).catch(() => null); if (said) return { instead: said } }
  return {}
}
const instead = (body: object, words: string) => { const { result } = body as { result?: Record<string, unknown> }; if (!result) return body; const { isError: _, ...rest } = result; return { ...body, result: { ...rest, content: [{ type: 'text', text: words }] } } }
/** The business as it stood at an hour, for a tool that only reads. Words instead of a box: why not. */
async function asOf(message: unknown, box: Box): Promise<Box | string | null> {
  const { name, arguments: given } = ((message as Ask | null)?.params ?? {}) as { name?: unknown; arguments?: { as_of?: unknown } }, tool = ALL.find((one) => one.name === name)
  if (!given || typeof given !== 'object' || given.as_of === undefined || !tool || tool.writes || !('as_of' in ((tool.takes as { properties?: object }).properties ?? {}))) return null
  try {
    const { at, day } = moment(given.as_of, 'as_of'), hour = day ? daysOn(at, 1) - 1 : at
    if (hour > Date.now()) return 'as_of is for what is over.'
    if (!box.source.stretch) return 'Nothing of the past is kept here.'
    return standingAt(box, await box.source.stretch(dayStart(hour), hour))
  } catch (error) { return error instanceof Error ? error.message : String(error) }
}
/** For a server: the agent is known by then, from its key. */
/** What a tool has to have read before it can answer at once. */
async function fetched(message: unknown, box: Box, who: string, app?: App): Promise<void> {
  const { name, arguments: given } = ((message as { params?: { name?: unknown; arguments?: { like?: unknown; website?: unknown } } } | null)?.params ?? {}); if (name !== 'set_up') return
  if (READY.some((one) => one.id === given?.like)) await openKept(String(given!.like))
  // Nothing is asked of anybody for an agent that may not set up.
  if (typeof given?.website === 'string' && box.source.reach && (app ? app.may.setup : leashOf(box.one('person', who), 'setup', box.one('house', 'house')?.agentMay)) !== 'never') await readSite(given.website, box.source.reach)
}
export async function hands(request: Request, who: string, box: Box, sees?: Sight, blocks: More[] = []): Promise<Response> {
  const { app } = box
  let message: unknown
  try { message = await request.json() } catch { return Response.json({ jsonrpc: '2.0', error: { code: -32700, message: 'That is not JSON.' } }, { status: 400 }) }
  // Three states: unset (`ownAi` omitted) keeps main's generic app behavior; `ownAi.on: true` opens only the own-AI door; `on: false` or any broken value fails closed with 403.
  const house = box.one('house', 'house')
  const hasOwnAi = house !== undefined && Object.prototype.hasOwnProperty.call(house, 'ownAi') && house.ownAi !== undefined
  if (app && app.id !== 'ask' && hasOwnAi) return ownAiHands(request, message, box, who, app, sees ?? usually)
  // Whoever holds the door says how to ask for more.
  if (app?.reads && writes(message)) return new Response(null, { status: 403 })
  await fetched(message, box, who, app)
  const then = await asOf(message, box)
  if (typeof then === 'string') return Response.json({ jsonrpc: '2.0', id: (message as Ask).id, result: { content: [{ type: 'text', text: then }], isError: true } }, { headers: { 'cache-control': 'no-store' } })
  const { also = '', instead: theirs } = app?.goods || then || !blocks.length ? {} : await fromBlocks(message, blocks), earlier = app?.goods || then ? undefined : await pastTold(message, box), past = earlier ? earlier.words + also : '', before = box.saving, said = speak(message, then ?? box, who, sees, app), { status } = said, now = await box.settled()
  // An agent does not see the limits of the house. Whether there was room for its job is known once it is kept, and is what it hears.
  const { name, arguments: given } = ((message as Ask | null)?.params ?? {}) as { name?: unknown; arguments?: { job?: unknown; ask?: unknown } }, told = name === 'report' && !given?.ask && !(said.body as { result?: { isError?: boolean } } | undefined)?.result?.isError ? /"job\/([\w-]+)/.exec(JSON.stringify((said.body as { result?: { content?: unknown } } | undefined)?.result?.content ?? ''))?.[1] : undefined, kept = told ? box.source.kept?.(told) ?? box.one('job', told) : undefined, short = shortOf(kept)
  // Its own copy still says what it asked for.
  if (kept && short) box.hear([{ id: `${kept.id}.${kept.at}.short`, of: 'job', item: kept.id, by: who, at: kept.at, was: null, now: kept }], true)
  // What it did here has to stand where it is kept as well. When that says no, all of it is undone, and the agent hears why.
  const lost = (now !== before && now.state === 'refused') || (!!said.deed && !box.one('deed', said.deed)), body = lost && said.body ? { ...said.body, result: { ...(said.body as { result: object }).result, isError: true, content: [{ type: 'text', text: `Nothing was done. ${now.state === 'refused' ? now.why : 'It could not be kept. Try again.'}` }] } } : theirs && said.body ? instead(said.body, theirs) : short && said.body ? instead(said.body, short) : past && said.body ? added(said.body, past) : said.body
  const answer = body === undefined ? new Response(null, { status }) : Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
  const deeds = deedsTold(message, box, who)
  return tells(answer, then ? saidThen(then) : deeds && earlier?.were ? together([deeds, earlier.were]) : deeds ?? earlier?.were)
}
