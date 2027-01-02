// origin: siso build. The core's side of `@agency-os/sdk`: what extensions declared, put to work in this server. Nothing here names one of them.
//   /api/ext                          what is there for whoever asks, and its pages
//   /api/ext/<extension>/<path>       its routes
//   /api/ext/<extension>/pages/<id>   a page of it, as HTML for a closed frame
// What goes wrong in an extension stays there: the caller hears that it failed, the log says why, and the workspace goes on.
import { isActive, type Caller, type Context, type Entry, type ExtensionDefinition, type Item, type Json, type PageEntry, type Records, type Registry, type ToolField, type ToolSpec, type Who } from '../../packages/sdk/index.ts'
import type { Box } from '../base/box.ts'
import type { CountryPack } from '../base/country-pack.ts'
import { isOwner } from '../base/line.ts'
import { KINDS, type House, type Kind, type Person } from '../base/model.ts'
import { batchJob, type Job } from './jobs.ts'

/** The ports the core has, and what it expects in each. */
export const servicesOf = (registry: Registry): { countryPack?: CountryPack } => { const countryPack = registry.service<CountryPack>('country-pack'); return countryPack ? { countryPack } : {} }

type Hands = (request: Request, agent: string, box: Box) => Response | Promise<Response>
const MINUTE = 60_000, MOST_ROWS = 1_000
/** Of what an extension answers, only these go on: no cookie, no policy and no redirect of its own. */
const PASSED = ['content-type', 'content-disposition', 'content-language', 'cache-control', 'etag', 'last-modified']
const house = (box: Pick<Box, 'one'>) => box.one('house', 'house') as House
const callerOf = ({ id, name, access, roles }: Person): Caller => Object.freeze({ id, name, access, roles: Object.freeze([...roles ?? []]) })
const may = (who: Who | undefined, person: Person) => person.access !== 'guest' && !person.left && (who !== 'owner' || isOwner(person))

function recordsOf(box: Box): Records {
  const kindOf = (kind: string) => { if (!KINDS.includes(kind as Kind)) throw new Error(`There are no records called ${kind}`); return kind as Kind }
  return {
    count: (kind) => box.all(kindOf(kind)).length,
    list: (kind, { from = 0, limit = 200 } = {}) => structuredClone(box.all(kindOf(kind)).slice(from, from + Math.min(Math.max(0, limit), MOST_ROWS))) as unknown as Item[],
    one: (kind, id) => { const one = box.one(kindOf(kind), id); return one ? structuredClone(one) as unknown as Item : undefined },
  }
}
/** Why this does not fit what the tool takes. Nothing: it does. */
function amiss(input: unknown, { properties, required = [] }: ToolSpec['input']): string | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'The arguments are an object.'
  const given = input as Record<string, unknown>, fits = ({ type }: ToolField, value: unknown) => (type === 'integer' ? Number.isSafeInteger(value) : type === 'number' ? typeof value === 'number' && Number.isFinite(value) : typeof value === type)
  for (const key of required) if (given[key] === undefined) return `${key} is missing.`
  for (const [key, value] of Object.entries(given)) {
    if (!Object.hasOwn(properties, key)) return `There is no ${key} here. It takes: ${Object.keys(properties).join(', ') || 'nothing'}.`
    const field = properties[key]!
    if (!fits(field, value)) return `${key} has to be: ${field.type}.`
    if (field.enum && !field.enum.includes(value as string)) return `${key} is one of: ${field.enum.join(', ')}.`
  }
  return undefined
}

export interface ExtensionRoom {
  registry?: Registry
  box: Box
  env: (name: string) => string | undefined
  fetch: typeof fetch
  say: (en: string, vi: string) => string
  /** The workspace as the owner has it, for what runs by itself. */
  ownerBox: () => Promise<Box>
  /** Somebody used what this extension brings. */
  used?: (extension: string, by: 'person' | 'agent') => void
}
export function openExtensions({ registry, box, env, fetch: way, say, ownerBox, used }: ExtensionRoom) {
  registry?.seal()
  const there = (one: ExtensionDefinition) => isActive(one, house(box))
  const contextOf = (one: ExtensionDefinition): Context => {
    const { name, currency, lang } = house(box)
    return { extension: one.id, house: Object.freeze({ name, currency, lang }), fetch: way, env: (key) => { if (!one.env?.includes(key)) throw new Error(`${one.id} did not declare that it reads ${key}`); return env(key) } }
  }
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
  const gone = () => json({ why: say('There is nothing here.', 'Không có gì ở đây.') }, 404)
  const shut = () => json({ why: say('That is not open to you.', 'Mục này không mở cho bạn.') }, 403)
  const broke = (one: ExtensionDefinition, error: unknown) => { console.error(`extension ${one.id}:`, error); return json({ why: say('That did not work here. The rest goes on.', 'Mục này gặp lỗi. Các phần khác vẫn hoạt động.') }, 502) }
  const pagesFor = (person: Person): PageEntry[] => (registry?.pages() ?? []).filter(({ extension, spec }) => there(extension) && may(spec.who, person)).map(({ extension, key, spec: { id, label, icon } }) => ({ key, extension: extension.id, id, label, ...(icon ? { icon } : {}) }))
  const toolsFor = (agent: Person | undefined): readonly Entry<ToolSpec>[] => (!agent || !registry ? [] : registry.tools().filter(({ extension, spec }) => there(extension) && may(spec.who, agent)))

  return {
    pagesFor,
    /** Everything under `/ext`. `request` is made when a route is there for it, so nobody's upload is read for nothing. */
    async handle(method: string, path: string, person: Person, seat: () => Promise<Box>, request: (rest: string) => Promise<Request>): Promise<Response> {
      if (!may('staff', person)) return shut()
      if (path === '/ext') return method === 'GET' ? json({ extensions: (registry?.extensions() ?? []).filter(there).map(({ id, version, name }) => ({ id, version, name })), pages: pagesFor(person) }) : json({}, 405)
      const [, id = '', rest = '/'] = /^\/ext\/([a-z0-9-]+)(\/.*)?$/.exec(path) ?? [], one = registry?.get(id)
      if (!one || !there(one)) return gone()
      const page = /^\/pages\/([a-z0-9-]+)$/.exec(rest)?.[1]
      if (page !== undefined) {
        const spec = one.pages?.find((each) => each.id === page)
        if (!spec) return gone()
        if (method !== 'GET') return json({}, 405)
        if (!may(spec.who, person)) return shut()
        try { const html = await spec.render({ ...contextOf(one), caller: callerOf(person), records: recordsOf(await seat()) }); used?.(id, 'person'); return json({ html: String(html) }) } catch (error) { return broke(one, error) }
      }
      const hit = registry!.route(id, method, rest)
      if (!hit) return gone()
      if (hit === 'method') return json({}, 405)
      if (!may(hit.spec.who, person)) return shut()
      const asked = await request(rest), records = recordsOf(await seat())
      try {
        const said = await hit.spec.handle(asked, { ...contextOf(one), caller: callerOf(person), records, params: Object.freeze({ ...hit.params }) })
        if (!(said instanceof Response)) throw new Error(`${hit.key} did not answer with a Response`)
        if (said.status >= 300 && said.status < 400) throw new Error(`${hit.key} sends people elsewhere`)
        const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
        for (const name of PASSED) { const value = said.headers.get(name); if (value !== null) headers.set(name, value) }
        // It stands under this address, so a page among its answers runs nothing here.
        if (/html|svg|xml/.test(headers.get('content-type') ?? 'html')) headers.set('content-security-policy', 'sandbox')
        if (said.ok) used?.(id, person.agent ? 'agent' : 'person')
        return new Response(said.body, { status: said.status, headers })
      } catch (error) { return broke(one, error) }
    },
    /** What agents can do here, and what the extensions add to it. An app from outside sees none of these: what it may have was agreed without them. */
    hands: (core: Hands): Hands => async (request, agent, theirs) => {
      const open = theirs.app ? [] : toolsFor(box.one('person', agent))
      if (!open.length) return core(request, agent, theirs)
      const asked = await request.clone().json().catch(() => null) as { id?: string | number | null; method?: unknown; params?: { name?: unknown; arguments?: unknown; _meta?: unknown } } | null
      const entry = asked?.method === 'tools/call' ? open.find(({ key }) => key === asked.params?.name) : undefined
      if (entry && asked!.id !== undefined && asked!.id !== null) {
        const { extension, spec } = entry, input = asked!.params?.arguments ?? {}, wrong = amiss(input, spec.input)
        const answer = (text: string, isError = false) => json({ jsonrpc: '2.0', id: asked!.id, result: { ...(asked!.params?._meta ? { resultType: 'complete' } : {}), content: [{ type: 'text', text }], ...(isError ? { isError } : {}) } })
        if (wrong) return answer(wrong, true)
        try {
          const said = await spec.run(input as Record<string, Json>, { ...contextOf(extension), caller: callerOf(box.one('person', agent)!) })
          used?.(extension.id, 'agent')
          return answer(typeof said === 'string' ? said : JSON.stringify(said))
        } catch (error) { console.error(`extension ${extension.id}:`, error); return answer('That did not work here.', true) }
      }
      const said = await core(request, agent, theirs)
      if (asked?.method !== 'tools/list' || !said.ok) return said
      const body = await said.clone().json().catch(() => null) as { result?: { tools?: unknown[]; cacheScope?: string } } | null
      if (!body?.result?.tools) return said
      const { cacheScope } = body.result, more = open.map(({ key, spec }) => ({ name: key, title: spec.name.replaceAll('_', ' '), description: spec.about, inputSchema: { type: 'object', properties: spec.input.properties, ...(spec.input.required?.length ? { required: [...spec.input.required] } : {}) }, annotations: { readOnlyHint: true, openWorldHint: false } }))
      // What is listed hangs on this house by now, so nobody in between keeps it for another.
      return Response.json({ ...body, result: { ...body.result, tools: [...body.result.tools, ...more], ...(cacheScope ? { cacheScope: 'private' } : {}) } }, { status: said.status, headers: { 'cache-control': 'no-store' } })
    },
    jobs: (most: number): Job[] => (registry?.jobs() ?? []).map(({ extension, key, spec }): Job => {
      const name: Pick<Job, 'name'> = spec.label ? { name: [spec.label.en, spec.label.vi ?? spec.label.en] } : {}, every = spec.everyMinutes * MINUTE
      const context = async (signal: AbortSignal) => ({ ...contextOf(extension), records: recordsOf(await ownerBox()), signal })
      const { batch } = spec
      if (!batch) return { id: key, ...name, every, most, run: async (signal) => (there(extension) ? await spec.run!(await context(signal)) : 0) }
      const job = batchJob<Json>({ id: key, ...name, every, most, start: batch.start, ...(batch.version ? { version: batch.version } : {}), ...(batch.budget ? { budget: batch.budget } : {}), chunk: async (bite) => batch.chunk(bite, await context(bite.signal)) })
      // Switched off in the middle, it keeps its place.
      return { ...job, run: (signal, asked, point) => (there(extension) ? job.run(signal, asked, point) : 0) }
    }),
  }
}
