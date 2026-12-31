// origin: siso build. The keys of outside services (`keys/services.ts`). Each is sealed under its own name (seal.ts), read again every time it
// is used, so what it feeds is on the moment it is pasted and off the moment it is taken away. Nothing here hands one to a page.
import type { Joined, JoinedField, Service } from '../keys/services.ts'
import { SERVICES, typedOf, type Wrong } from '../keys/services.ts'
import { hide } from './say.ts'
import type { Seal } from './seal.ts'
import type { Keep } from './sql.ts'
import { tryOut } from './try-key.ts'

type Own = Pick<Service, 'name' | 'fields'> & Partial<Service>
export interface Vaulting { keep: Pick<Keep, 'secrets' | 'beside'>; seal: Seal; /** What stands in the server's own surroundings. */ env?: (name: string) => string | undefined; own?: Record<string, Own>; fetch?: typeof fetch }
export type Values = Record<string, string>
/** Why it was not kept: something typed is not right (`wrong`), the service does not know it (`no`), or it did not answer (`quiet`). */
export type Refused = { wrong: Wrong } | { no: true } | { quiet: true }
export async function openVault({ keep, keep: { secrets }, seal, env = () => undefined, own = {}, fetch: way = fetch }: Vaulting) {
  const all: Own[] = [...SERVICES, ...Object.entries(own).map(([name, one]) => ({ ...one, id: `own-${name}` }))], find = (id: string) => all.find((one) => one.id === id)
  const keyOf = (id: string, field: string) => `service/${id}/${field}`, given = (name: string | undefined) => (name && env(name)?.trim()) || undefined
  const about = async (id: string) => { const text = await secrets.get(`service/${id}`); return text ? (JSON.parse(text) as { by: string; at: number; line?: string }) : null }
  let line: Promise<unknown> = Promise.resolve()
  const turn = <T>(run: () => Promise<T>): Promise<T> => { const next = line.then(run, run); line = next.catch(() => {}); return next }
  /** Every field that is there. `lost`: one is kept that this server cannot open. */
  async function read(one: Own): Promise<{ values: Values; lost: boolean; from: Set<string> }> {
    const values: Values = {}, from = new Set<string>(); let lost = false
    for (const { id, env: name, secret } of one.fields) {
      const near = given(name), key = keyOf(one.id!, id), sealed = near ? null : await secrets.get(key)
      if (near) { values[id] = near; from.add(id) } else if (sealed) { const value = await seal.open(key, sealed); if (value === null) lost = true; else values[id] = value }
      if (secret && values[id]) hide(values[id])
    }
    return { values, lost, from }
  }
  const whole = (one: Own, values: Values) => one.fields.every((field) => field.optional || !!values[field.id])
  const shown = async (one: Own): Promise<Joined> => {
    const { values, lost, from } = await read(one), known = await about(one.id!)
    const fields = one.fields.map(({ id, secret }): JoinedField => { const value = values[id]; return from.has(id) ? { id, set: true, from: 'server' } : value === undefined ? { id, set: false } : secret ? { id, set: true, ...(value.length >= 20 ? { end: value.slice(-4) } : {}) } : { id, set: true, says: value } })
    return { id: one.id!, on: whole(one, values), fields, ...(lost ? { why: 'lost' as const } : {}), ...(known ? { by: known.by, at: known.at, ...(known.line ? { line: known.line } : {}) } : {}), ...(SERVICES.includes(one as Service) ? {} : { own: { name: one.name, ...(one.line ? { line: one.line } : {}), ...(one.where ? { where: one.where } : {}), fields: one.fields.map(({ shape: _shape, env: _env, ...rest }) => rest) } }) }
  }
  return {
    ready: seal.ready,
    knows: (id: string) => find(id)?.name,
    /** For whatever uses it, on this server only. Null: not all of it is there. */
    async get(id: string): Promise<Values | null> { const one = find(id); if (!one) return null; const { values } = await read(one); return whole(one, values) ? values : null },
    list: () => Promise.all(all.map(shown)),
    /** Tried first, kept after: a wrong key is said at once, and what was there goes on working. */
    put: (id: string, typed: Record<string, unknown>, by: string): Promise<Joined | Refused> => turn(async () => {
      const one = find(id)!, had = await read(one), looked = typedOf(one.fields, typed, (field) => !!had.values[field])
      if (!('typed' in looked)) return { wrong: looked }
      for (const { id: field, secret } of one.fields) if (secret && looked.typed[field]) hide(looked.typed[field])
      const next = { ...had.values, ...looked.typed }, said = await tryOut(id, Object.fromEntries(Object.entries(next).map(([field, value]) => [field, had.from.has(field) ? had.values[field]! : value])), way)
      if ('no' in said || 'quiet' in said) return said
      for (const [field, value] of Object.entries(looked.typed)) await secrets.put(keyOf(id, field), await seal.shut(keyOf(id, field), value))
      await secrets.put(`service/${id}`, JSON.stringify({ by, at: Date.now(), ...(said.line ? { line: said.line } : {}) }))
      return shown(one)
    }),
    /** What a service gave in place of what it had: written down at once, without trying it, since the old one is good no more. All of it or none: a new
     *  token beside an old word for the next one would lock the business out for good. */
    renew: (id: string, values: Values): Promise<void> => turn(async () => {
      const shut: [key: string, value: string][] = []
      for (const [field, value] of Object.entries(values)) { hide(value); shut.push([keyOf(id, field), await seal.shut(keyOf(id, field), value)]) }
      await keep.beside((run) => { for (const [key, value] of shut) run('INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)', key, value) })
    }),
    end: (id: string) => turn(async () => { for (const [key] of await secrets.list(`service/${id}/`)) await secrets.take(key); await secrets.take(`service/${id}`) }),
  }
}
export type Vault = Awaited<ReturnType<typeof openVault>>
