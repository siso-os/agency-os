// origin: siso build. The ports that modules of a business fill by declaring themselves (`<module>/extension.ts`, written against `@agency-os/sdk`).
// The core says here what it expects in each and looks it up; it imports none of them. A house that was not given the module runs on without it.
import type { Box } from '../base/box.ts'
import { ExtensionRefused, type ExtensionDefinition, type Registry } from '../../packages/sdk/index.ts'
import type { Lang } from '../base/model.ts'
import type { Reach } from './reach.ts'
import type { Leaving, Send } from './send.ts'
import type { Keep } from './sql.ts'

type InTurn = <T>(run: () => Promise<T>) => Promise<T>
type Answers = (request: Request, from: string) => Promise<Response>
interface Door {
  box: Box; keep: Keep; inTurn: InTurn; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>
  /** Does it come from a page of ours? */ ours: (request: Request) => boolean
  fonts?: string; address?: string | undefined
}
/** The open jobs: a public door, and a round that writes to who applied and says whose papers are due to go. */
export interface HiringPort {
  path: string
  door(room: Door & { mails: () => Promise<boolean> }): Answers
  lettersOut(box: Box, send: Pick<Send, 'add' | 'rules'>, inTurn: InTurn): Promise<number>
  outOfTime(box: Box): string[]
}
/** The newsletter: a public door, and a round that sends. */
export interface NewsPort {
  path: string
  door(room: Door & { send: Pick<Send, 'add' | 'rules'>; soon: () => void }): {
    open: Answers
    /** Somebody asked for the letters elsewhere in this house: in the web shop, say. */ join(reader: { mail: string; name?: string | undefined; lang: Lang; how: 'web' | 'order' | 'hand' }): Promise<boolean>
    stop(): Promise<void>
  }
  round(room: { box: Box; keep: Keep; send: () => Send; inTurn: InTurn; address?: string | undefined; soon: () => void }): {
    look(): Promise<number>; wants(one: Leaving): boolean; made(one: Leaving): ReturnType<NonNullable<Parameters<typeof import('./send.ts').openSend>[0]['made']>>
  }
}
/** The news of the world outside, for the morning page. */
export interface OutsideNewsPort { open(room: { box: Box; reach: Reach | undefined; inTurn: InTurn; zero: () => boolean }): () => Promise<number> }

export interface Ports { hiring: HiringPort; news: NewsPort; 'outside-news': OutsideNewsPort }
const SHAPE: { [Port in keyof Ports]: { [Part in keyof Ports[Port]]: 'function' | 'path' } } = {
  hiring: { path: 'path', door: 'function', lettersOut: 'function', outOfTime: 'function' },
  news: { path: 'path', door: 'function', round: 'function' },
  'outside-news': { open: 'function' },
}
const PATH = /^\/[a-z][a-z0-9-]*$/, portIn = (name: string): name is keyof Ports => Object.hasOwn(SHAPE, name)
/** Refuses an extension that fills one of these ports with something else than the core will call. Checked before it goes in, so it never half works. */
export function fitsPorts(one: ExtensionDefinition): ExtensionDefinition {
  for (const [port, value] of Object.entries(one?.services ?? {})) {
    if (!portIn(port)) continue
    const no = (why: string): never => { throw new ExtensionRefused('INVALID', one.id, `the port ${port} ${why}`) }
    if (!value || typeof value !== 'object') no('is filled with an object')
    const given = value as Record<string, unknown>, shape: Record<string, 'function' | 'path'> = SHAPE[port]
    for (const [part, kind] of Object.entries(shape)) if (kind === 'path' ? typeof given[part] !== 'string' || !PATH.test(given[part]) : typeof given[part] !== 'function') no(kind === 'path' ? `needs ${part}, an address like /jobs` : `needs ${part}, something to call`)
    const strange = Object.keys(given).filter((part) => !Object.hasOwn(shape, part))
    if (strange.length) no(`does not know ${strange.join(', ')}`)
  }
  return one
}
/** What fills a port in this server. Nothing: this business does without. */
export const portOf = <Port extends keyof Ports>(registry: Registry | undefined, port: Port): Ports[Port] | undefined => registry?.service<Ports[Port]>(port)
/** Is this address the port's own page, or one below it? */
export const isAt = (port: { path: string } | undefined, pathname: string) => !!port && (pathname === port.path || pathname.startsWith(`${port.path}/`))
