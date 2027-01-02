// origin: siso build. What an extension may declare, and what it is handed when it runs. Types, one constant and one function that gives back what it got.
// Nothing here may import from the workspace: an extension built against this file runs on any core that speaks the same contract.

/** The contract this SDK speaks. A core refuses an extension written for another one. */
export const SDK_CONTRACT = 1 as const

/** Words in the languages of the house. English is always there. */
export interface Words { en: string; vi?: string }
/** `staff`: everybody who works here. `owner`: owners only. A guest never reaches an extension. */
export type Who = 'staff' | 'owner'
export type Awaitable<T> = T | Promise<T>
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

export interface Caller { readonly id: string; readonly name: string; readonly access: string; readonly roles: readonly string[] }
export interface HouseFacts { readonly name: string; readonly currency: string; readonly lang: 'en' | 'vi' }
export type Item = Readonly<Record<string, unknown>> & { readonly id: string }
/** What the caller may see, and no more. Every answer is a copy, so an extension cannot change the books by writing to one. */
export interface Records {
  count(kind: string): number
  /** At most 1,000 at a time; 200 when nothing is said. */
  list(kind: string, page?: { from?: number; limit?: number }): readonly Item[]
  one(kind: string, id: string): Item | undefined
}

/** What every handler is given. */
export interface Context {
  readonly extension: string
  readonly house: HouseFacts
  /** The way out of this server. It obeys the house's egress rules; the global `fetch` does not. */
  readonly fetch: typeof fetch
  /** A setting of the machine. Only the names in `env` of the definition are answered; asking for another throws. */
  env(name: string): string | undefined
}
export interface RouteContext extends Context { readonly caller: Caller; readonly records: Records; readonly params: Readonly<Record<string, string>> }
/** A tool is not handed records: what an agent may be told is decided in the core's own tools. */
export interface ToolContext extends Context { readonly caller: Caller }
export interface PageContext extends Context { readonly caller: Caller; readonly records: Records }
export interface JobContext extends Context { readonly records: Records; readonly signal: AbortSignal }

/** Answers under `/api/ext/<extension><path>`. A word that begins with a colon takes whatever stands there: `/orders/:id`. */
export interface RouteSpec {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  who?: Who
  handle(request: Request, context: RouteContext): Awaitable<Response>
}
/** A tool for the agents of the house. They call it `<extension>_<name>`, with the dashes of the extension as underscores. It only reads. */
export interface ToolSpec {
  name: string
  about: string
  /** A flat JSON Schema: `properties` with a `type` each, and `required`. What does not fit never reaches `run`. */
  input: { properties: Readonly<Record<string, ToolField>>; required?: readonly string[] }
  who?: Who
  run(input: Readonly<Record<string, Json>>, context: ToolContext): Awaitable<Json>
}
export interface ToolField { type: 'string' | 'number' | 'integer' | 'boolean'; description?: string; enum?: readonly (string | number)[] }
/** A page in the menu. It is drawn on the server and shown in a closed frame, where no script runs. */
export interface PageSpec {
  id: string
  label: Words
  /** The name of a drawing of the kit (`Truck`, `Landmark`). */
  icon?: string
  who?: Who
  render(context: PageContext): Awaitable<string>
}

/** A page as the menu of whoever may open it has it. `key` is its place in the address of the workspace. */
export interface PageEntry { key: string; extension: string; id: string; label: Words; icon?: string }

/** One bite of a long job. `once` is the same when the same bite runs again after a crash: hand it to whatever must not happen twice. */
export interface ChunkInput<Cursor> { readonly cursor: Cursor; readonly once: string; readonly left: number; readonly signal: AbortSignal }
export interface ChunkResult<Cursor> { cursor: Cursor; did: number; done?: boolean }
export interface BatchSpec<Cursor extends Json = Json> {
  /** Raise it when the shape of the cursor changes: what was kept under another number begins again. */
  version?: number
  start: Cursor
  /** It stops between two bites when either is used up, and goes on from there at the next tick. */
  budget?: { items?: number; ms?: number }
  chunk(input: ChunkInput<Cursor>, context: JobContext): Awaitable<ChunkResult<Cursor>>
}
interface JobBase { id: string; label?: Words; everyMinutes: number }
/** `run` says how much it did. `batch` is for what takes longer than one turn. */
export type JobSpec = JobBase & ({ run(context: JobContext): Awaitable<number | void>; batch?: undefined } | { batch: BatchSpec; run?: undefined })

/** One whole extension, as data. Nothing in it runs until the core calls it. */
export interface ExtensionDefinition {
  contract: typeof SDK_CONTRACT
  /** Small letters, digits and dashes. It stands in every address, tool and job this brings. */
  id: string
  version: string
  name: Words
  /** It is there only in a house with these facts. Left out: in every house. */
  when?: { currency?: string }
  /** The machine settings it may read, by name. */
  env?: readonly string[]
  routes?: readonly RouteSpec[]
  tools?: readonly ToolSpec[]
  pages?: readonly PageSpec[]
  jobs?: readonly JobSpec[]
  /** What fills a port of the core, by the name of the port (`country-pack`). One extension to a port. */
  services?: Readonly<Record<string, unknown>>
}

/** Says what an extension is, with every part checked by the type checker. */
export const defineExtension = (definition: ExtensionDefinition): ExtensionDefinition => definition
/** The same for a job in bites, which keeps the type of its cursor inside. */
export const defineBatch = <Cursor extends Json>(batch: BatchSpec<Cursor>): BatchSpec => batch as unknown as BatchSpec

/** The file `extension.json` beside a bundle that is loaded when the server starts. */
export interface BundleManifest {
  contract: typeof SDK_CONTRACT
  id: string
  version: string
  /** One file, with everything it needs inside. */
  entry: string
  /** The SHA-256 of that file, in small hex. */
  sha256: string
}
/** What a bundle is handed when its default export is a function, so it needs no import at all. */
export interface Sdk { readonly contract: typeof SDK_CONTRACT; readonly defineExtension: typeof defineExtension; readonly defineBatch: typeof defineBatch }
export const SDK: Sdk = Object.freeze({ contract: SDK_CONTRACT, defineExtension, defineBatch })
export type BundleExport = ExtensionDefinition | ((sdk: Sdk) => Awaitable<ExtensionDefinition>)
