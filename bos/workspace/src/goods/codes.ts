// origin: a partner's rules, taken over as code and set on our own tables.
// Codes we give out ourselves, for goods that came without one: thirteen digits that begin with 200, which no maker may print, so ours never meets
// one of theirs. A number that was ever used is not used again. What has a code keeps it. No page in here.
import { ean13Check } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { misread, plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import type { Thing } from './list.ts'

const HEAD = '200'
export const isOurs = (code: string) => new RegExp(`^${HEAD}\\d{10}$`).test(plainCode(code)) && !misread(code)
export const ownCode = (n: number): string => { const digits = `${HEAD}${String(n).padStart(9, '0')}`; return `${digits}${ean13Check(digits)}` }

export interface Codes { /** Nothing a scanner can read. */ none: Thing[]; /** One code on several of them. */ shared: { code: string; things: Thing[] }[]; /** The last digit cannot be right. */ wrong: Thing[]; fine: number }
export function codesIn(all: Thing[]): Codes {
  const by = new Map<string, Thing[]>(), some = all.filter((one) => one.table.sell!.code); for (const one of some) for (const code of new Set(one.codes.map(plainCode))) by.set(code, [...(by.get(code) ?? []), one])
  const shared = [...by].filter(([, things]) => things.length > 1).map(([code, things]) => ({ code, things })), none = some.filter((one) => !one.codes.length), wrong = some.filter((one) => one.codes.some(misread)), off = new Set([...none, ...wrong, ...shared.flatMap((one) => one.things)])
  return { none, shared, wrong, fine: some.length - off.size }
}
/** Gives each of them that has none a code of ours, as one step. Gives which got one. Done twice, the second time gives none. */
export function giveCodes(box: Box, some: readonly Thing[], may: (one: Thing, field: string) => boolean = () => true): Map<string, string> {
  return box.together(() => {
    const out = new Map<string, string>(), fields = new Map(box.all('table').flatMap((table) => (table.sell?.code ? [[table.id, table.sell.code] as const] : []))), said = (value: unknown) => String(value ?? '').trim()
    // What lies in the bin counts too: its label may still be on a shelf.
    const taken = new Set(box.all('row').flatMap((row) => (fields.has(row.table) ? said(row.values[fields.get(row.table)!]).split(/[,;\s]+/).map(plainCode) : [])))
    let n = Math.max(0, ...[...taken].filter(isOurs).map((code) => Number(code.slice(HEAD.length, 12))))
    for (const one of some) {
      const row = box.one('row', one.id), field = fields.get(one.table.id), column = field && one.table.fields.find((each) => each.id === field); if (!row || row.bin || !field || !column || said(row.values[field]) || !may(one, field)) continue
      let code = ''; do { n += 1; code = ownCode(n) } while (taken.has(code)); taken.add(code)
      box.patch('row', row.id, { values: { ...row.values, [field]: column.type === 'number' ? Number(code) : code }, at: Date.now(), by: box.me }); out.set(row.id, code)
    }
    return out
  })
}

/** The code a colour of a model gets: the model's own code and the colour behind it, without accents. `taken` holds plain codes and learns this one. */
export function kindCode(base: string, kind: string, taken: Set<string>): string {
  const head = base.trim().replace(/[,;\s]+/g, '-'), tail = fold(kind).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, ''); if (!head) return ''
  let code = tail ? `${head}-${tail}` : head; for (let n = 2; taken.has(plainCode(code)); n += 1) code = `${head}-${tail ? `${tail}-` : ''}${n}`
  taken.add(plainCode(code)); return code
}
/** Every code a product has. One in the bin does not count: what had this code was the same thing in the same colour. */
export const codesTaken = (box: Pick<Box, 'all'>): Set<string> => { const fields = new Map(box.all('table').flatMap((table) => (table.sell?.code ? [[table.id, table.sell.code] as const] : []))); return new Set(box.all('row').flatMap((row) => (!row.bin && fields.has(row.table) ? String(row.values[fields.get(row.table)!] ?? '').split(/[,;\s]+/).filter(Boolean).map(plainCode) : []))) }
