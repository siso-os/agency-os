// origin: siso build. Where extensions are put in and looked up. An extension goes in whole or not at all, two never share an address, and after the
// server has begun nothing more goes in.
import { SDK_CONTRACT, type ExtensionDefinition, type HouseFacts, type JobSpec, type PageSpec, type RouteSpec, type ToolSpec } from './contract.ts'

export type RefusalCode = 'CONTRACT' | 'INVALID' | 'DUPLICATE' | 'CONFLICT' | 'SEALED'
export class ExtensionRefused extends Error {
  readonly code: RefusalCode
  readonly extension: string
  constructor(code: RefusalCode, extension: string, why: string) { super(`${extension}: ${why}`); this.name = 'ExtensionRefused'; this.code = code; this.extension = extension }
}

export interface Entry<T> { readonly extension: ExtensionDefinition; readonly key: string; readonly spec: T }
export interface RouteHit extends Entry<RouteSpec> { readonly params: Readonly<Record<string, string>> }
export interface RegistryOptions {
  /** Names the core has given to its own tools already. */
  tools?: Iterable<string>
}

const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, TOOL = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/, VERSION = /^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/
const SEGMENT = /^(?:[A-Za-z0-9._~-]+|:[a-z][A-Za-z0-9]*)$/, ENV = /^[A-Z][A-Z0-9_]*$/, METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
const FIELDS = new Set(['string', 'number', 'integer', 'boolean']), KNOWN = new Set(['contract', 'id', 'version', 'name', 'when', 'env', 'routes', 'tools', 'pages', 'jobs', 'services'])
const isId = (value: unknown): value is string => typeof value === 'string' && value.length <= 32 && ID.test(value)
const words = (value: unknown) => !!value && typeof value === 'object' && typeof (value as { en?: unknown }).en === 'string' && !!(value as { en: string }).en.trim()
const cut = (path: string) => path.split('/').slice(1)
/** Two routes that answer the same addresses have the same shape, whatever their words are called. */
const shape = (spec: Pick<RouteSpec, 'method' | 'path'>) => `${spec.method} /${cut(spec.path).map((part) => (part.startsWith(':') ? ':' : part)).join('/')}`
export const toolName = (extension: string, name: string) => `${extension.replaceAll('-', '_')}_${name}`

function checked(given: ExtensionDefinition): ExtensionDefinition {
  const id = typeof given?.id === 'string' ? given.id.slice(0, 40) : 'extension'
  const no = (why: string, code: RefusalCode = 'INVALID'): never => { throw new ExtensionRefused(code, id, why) }
  if (!given || typeof given !== 'object') no('it is not a definition')
  if (given.contract !== SDK_CONTRACT) no(`it is written for contract ${String(given.contract)}, and this core speaks ${SDK_CONTRACT}`, 'CONTRACT')
  const strange = Object.keys(given).filter((key) => !KNOWN.has(key))
  if (strange.length) no(`it declares what nobody knows: ${strange.join(', ')}`)
  if (!isId(given.id)) no('its id is small letters, digits and dashes, 32 at most')
  if (typeof given.version !== 'string' || !VERSION.test(given.version)) no('its version is three numbers, like 1.0.0')
  if (!words(given.name)) no('it needs a name in English')
  if (given.when?.currency !== undefined && !/^[A-Z]{3}$/.test(given.when.currency)) no('when.currency is a three-letter code')
  for (const part of ['env', 'routes', 'tools', 'pages', 'jobs'] as const) if (given[part] !== undefined && !Array.isArray(given[part])) no(`${part} is a list`)
  for (const name of given.env ?? []) if (!ENV.test(name)) no(`env names a setting like SHOP_KEY, not ${name}`)
  const once = (what: string, keys: string[]) => { const seen = new Set<string>(); for (const key of keys) { if (seen.has(key)) no(`${what} ${key} is there twice`, 'DUPLICATE'); seen.add(key) } }
  const whoOf = (who: unknown, at: string) => { if (who !== undefined && who !== 'staff' && who !== 'owner') no(`${at}: who is staff or owner`) }
  for (const one of given.routes ?? []) {
    if (!METHODS.has(one.method)) no(`a route has a method, not ${String(one.method)}`)
    if (typeof one.path !== 'string' || !one.path.startsWith('/') || !cut(one.path).every((part) => SEGMENT.test(part) && part !== '.' && part !== '..')) no(`not an address: ${String(one.path)}`)
    const named = cut(one.path).filter((part) => part.startsWith(':'))
    if (new Set(named).size !== named.length) no(`${one.path} uses one name for two places`)
    if (cut(one.path)[0] === 'pages') no(`${one.path}: /pages belongs to the core`)
    if (typeof one.handle !== 'function') no(`${shape(one)} has no handler`)
    whoOf(one.who, shape(one))
  }
  once('the route', (given.routes ?? []).map(shape))
  for (const one of given.tools ?? []) {
    if (typeof one.name !== 'string' || !TOOL.test(one.name) || one.name.length > 40) no(`a tool is called like look_up, not ${String(one.name)}`)
    if (typeof one.about !== 'string' || one.about.trim().length < 10) no(`the tool ${one.name} says in a sentence what it is for`)
    const fields = one.input?.properties
    if (!fields || typeof fields !== 'object') no(`the tool ${one.name} says what it takes`)
    for (const [field, { type }] of Object.entries(fields)) if (!FIELDS.has(type)) no(`the tool ${one.name}: ${field} is a string, number, integer or boolean`)
    for (const field of one.input.required ?? []) if (!Object.hasOwn(fields, field)) no(`the tool ${one.name} needs ${field} and does not take it`)
    if (typeof one.run !== 'function') no(`the tool ${one.name} does nothing`)
    whoOf(one.who, one.name)
  }
  once('the tool', (given.tools ?? []).map((one) => one.name))
  for (const one of given.pages ?? []) { if (!isId(one.id)) no(`a page has an id, not ${String(one.id)}`); if (!words(one.label)) no(`the page ${one.id} needs a name in English`); if (typeof one.render !== 'function') no(`the page ${one.id} draws nothing`); whoOf(one.who, one.id) }
  once('the page', (given.pages ?? []).map((one) => one.id))
  for (const one of given.jobs ?? []) {
    if (!isId(one.id)) no(`a job has an id, not ${String(one.id)}`)
    if (!Number.isFinite(one.everyMinutes) || one.everyMinutes < 1) no(`the job ${one.id} runs every minute at most`)
    if ((typeof one.run === 'function') === (typeof one.batch?.chunk === 'function')) no(`the job ${one.id} has either run or batch`)
  }
  once('the job', (given.jobs ?? []).map((one) => one.id))
  for (const [port, value] of Object.entries(given.services ?? {})) { if (!isId(port)) no(`a port has an id, not ${port}`); if (value === undefined || value === null) no(`nothing is given to the port ${port}`) }
  return Object.freeze({ ...given })
}

export function createRegistry({ tools: coreTools = [] }: RegistryOptions = {}) {
  const all = new Map<string, ExtensionDefinition>(), tools = new Map<string, Entry<ToolSpec>>(), pages = new Map<string, Entry<PageSpec>>(), jobs = new Map<string, Entry<JobSpec>>(), ports = new Map<string, { extension: ExtensionDefinition; value: unknown }>()
  const takenTools = new Set(coreTools)
  let sealed = false
  const registry = {
    /** Puts one in, whole, or throws `ExtensionRefused` and leaves everything as it was. */
    add(given: ExtensionDefinition) {
      const one = checked(given), no = (code: RefusalCode, why: string): never => { throw new ExtensionRefused(code, one.id, why) }
      if (sealed) no('SEALED', 'the server has begun, so nothing more goes in')
      if (all.has(one.id)) no('DUPLICATE', 'an extension of that name is there already')
      const newTools = (one.tools ?? []).map((spec): Entry<ToolSpec> => ({ extension: one, key: toolName(one.id, spec.name), spec })), newPages = (one.pages ?? []).map((spec): Entry<PageSpec> => ({ extension: one, key: `ext-${one.id}-${spec.id}`, spec })), newJobs = (one.jobs ?? []).map((spec): Entry<JobSpec> => ({ extension: one, key: `ext-${one.id}-${spec.id}`, spec }))
      for (const { key } of newTools) if (takenTools.has(key) || tools.has(key)) no('CONFLICT', `the tool ${key} is taken${tools.has(key) ? ` by ${tools.get(key)!.extension.id}` : ' by the core'}`)
      // `a-b` with a page `c` and `a` with a page `b-c` come to the same name.
      for (const { key } of newPages) if (pages.has(key)) no('CONFLICT', `the page ${key} is taken by ${pages.get(key)!.extension.id}`)
      for (const { key } of newJobs) if (jobs.has(key)) no('CONFLICT', `the job ${key} is taken by ${jobs.get(key)!.extension.id}`)
      for (const port of Object.keys(one.services ?? {})) if (ports.has(port)) no('CONFLICT', `the port ${port} is filled by ${ports.get(port)!.extension.id}`)
      // Everything was looked at. From here on nothing can fail.
      all.set(one.id, one)
      for (const entry of newTools) tools.set(entry.key, entry)
      for (const entry of newPages) pages.set(entry.key, entry)
      for (const entry of newJobs) jobs.set(entry.key, entry)
      for (const [port, value] of Object.entries(one.services ?? {})) ports.set(port, { extension: one, value })
      return registry
    },
    /** The server has begun. */
    seal() { sealed = true; return registry },
    extensions: (): readonly ExtensionDefinition[] => [...all.values()],
    get: (id: string) => all.get(id),
    /** What fills a port. The core says what it expects there; an extension cannot. */
    service: <T>(port: string): T | undefined => ports.get(port)?.value as T | undefined,
    tools: (): readonly Entry<ToolSpec>[] => [...tools.values()],
    tool: (key: string) => tools.get(key),
    pages: (): readonly Entry<PageSpec>[] => [...pages.values()],
    jobs: (): readonly Entry<JobSpec>[] => [...jobs.values()],
    /** The route for an address below an extension. What is written out goes before what takes anything, word by word. */
    route(extension: string, method: string, path: string): RouteHit | 'method' | undefined {
      const one = all.get(extension), asked = cut(path)
      if (!one) return undefined
      let best: { spec: RouteSpec; params: Record<string, string>; rank: string } | undefined, other = false
      for (const spec of one.routes ?? []) {
        const parts = cut(spec.path), params: Record<string, string> = {}
        if (parts.length !== asked.length) continue
        let rank = ''
        const fits = parts.every((part, n) => {
          const said = asked[n]!
          if (!part.startsWith(':')) { rank += '0'; return part === said }
          rank += '1'
          if (!said) return false
          try { params[part.slice(1)] = decodeURIComponent(said) } catch { return false }
          return true
        })
        if (!fits) continue
        if (spec.method !== method) { other = true; continue }
        if (!best || rank < best.rank) best = { spec, params, rank }
      }
      return best ? { extension: one, key: `${method} ${best.spec.path}`, spec: best.spec, params: best.params } : other ? 'method' : undefined
    },
  }
  return registry
}
export type Registry = ReturnType<typeof createRegistry>

/** Is it there in this house? By its own condition, and an owner can switch it off like a page (`-<id>` among the places). */
export const isActive = (one: Pick<ExtensionDefinition, 'id' | 'when'>, house: Pick<HouseFacts, 'currency'> & { places?: readonly string[]; shut?: Readonly<Record<string, unknown>> }) =>
  (one.when?.currency === undefined || one.when.currency === house.currency) && !house.places?.includes(`-${one.id}`) && house.shut?.[one.id] === undefined
