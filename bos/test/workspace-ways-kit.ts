// A small business with a server of its own, and browsers that keep their cookies: for the tests of the doors.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newId, type Change, type Held, type Kind, type Kinds, type Person } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { codeAt, fromText, stepAt } from '../workspace/src/server/code.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served, type Serving } from '../workspace/src/server/server.ts'

export const AT = 'http://team.test', KEY = 'a key only this server has, long enough'
const folders: string[] = [], opened: Served[] = []
export const shutAll = async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) }
export const folder = () => { const made = mkdtempSync(join(tmpdir(), 'os-ways-')); folders.push(made); return made }
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
/** Ann owns it, Olga too; Bob and Cy work here; Gus is a guest; Scout is an agent. */
export const team = (): Held => { const held = bare({ name: 'Hearth and Loam' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('olga', { access: 'owner' }), PERSON('bob'), PERSON('cy'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true })] } }
export async function open(data = folder(), more: Partial<Serving> = {}) { const keep = sqliteKeep(data), os = await serve({ keep, first: team, seal: KEY, ...more }); opened.push(os); return Object.assign(os, { data, keep }) }
export type Os = Awaited<ReturnType<typeof open>>
export const stop = async (os: Os) => { opened.splice(opened.indexOf(os), 1); await os.close() }
export class Browser {
  jar = new Map<string, string>(); readonly os: Served; readonly from: string
  constructor(os: Served, from = '10.0.0.1') { this.os = os; this.from = from }
  async ask(method: string, path: string, body?: unknown, lines: Record<string, string> = {}): Promise<Response> {
    const answer = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.jar.size ? { cookie: [...this.jar].map(([name, one]) => `${name}=${one}`).join('; ') } : {}), ...lines }, body: body === undefined ? undefined : JSON.stringify(body) }), this.from)
    for (const one of answer.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return answer
  }
  async say<T = Record<string, never>>(method: string, path: string, body?: unknown) { const answer = await this.ask(method, path, body); return { status: answer.status, wait: Number(answer.headers.get('retry-after') ?? 0), ...((await answer.json().catch(() => ({}))) as T) } }
  enter(name: string, word: string, code?: string) { return this.say<{ who?: string; code?: boolean; why?: string }>('POST', '/api/door/word', { name, word, code }) }
  async who() { return (await this.say<{ who: string | null }>('GET', '/api/hello')).who }
  put(...changes: Change[]) { return this.say<{ why?: string }>('POST', '/api/changes', { changes }) }
}
export const linkOf = async (os: Served, person: string) => (await os.link(person)).split('/').at(-1)!
/** Signed in by the link this server prints. */
export async function came(os: Served, person: string, from?: string) { const one = new Browser(os, from); await one.ask('POST', '/api/door', { link: await linkOf(os, person) }); return one }
export const WORD = 'three warm loaves'
export async function named(os: Served, person: string, word = WORD, from?: string) { const one = await came(os, person, from), done = await one.say('POST', '/api/way/word', { name: person, word }); if (done.status !== 200) throw new Error(JSON.stringify(done)); return one }
/** What the app on their phone shows. `off`: so many steps of thirty seconds away. */
export const shows = (key: string, off = 0, now = Date.now()) => codeAt(fromText(key), stepAt(now) + off)
/** The code of the thirty seconds before, so that a test still has this one to use. Where the clock ticks over on its way it is two steps old and refused: then once more. */
export async function twoStep(os: Served, person: string, from?: string) {
  const one = await named(os, person, WORD, from), { key } = await one.say<{ key: string }>('POST', '/api/way/step', { was: WORD })
  const turnOn = async () => one.say<{ codes?: string[] }>('POST', '/api/way/step/on', { code: await shows(key, -1) }), codes = (await turnOn()).codes ?? (await turnOn()).codes!
  return { one, key, codes }
}
export const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'whoever', at: 1 })
