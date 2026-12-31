// origin: siso build. What a yes from a chat would do, told line by line: every field that changes, as it is and as it would be. What cannot
// be told whole in a card is not answered there. And the mark of all of it, so that a button counts for nothing else than what stood above it.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { KINDS, type Bill, type Change, type Day, type Doc, type Kind, type Lang, type Message, type Notice, type Person, type Remark, type Row, type Thread, type Turn } from '../base/model.ts'
import { plain } from '../hands/names.ts'
import type { Ask } from '../modules.tsx'

/** So many lines, each so long: more is read in the workspace. */
const LINES = 8, LONG = 500
/** Said by the server or by the clock, and nothing somebody would read. */
const QUIET = new Set(['at', 'by', 'made', 'order', 'id', 'table', 'values', 'maker', 'took', 'done'])
const about = (box: Box, name: string, now: string, was: string) => (was && now ? `${name}: ${was} → ${now}` : was ? `${name}: ${was} → ${box.one('house', 'house')?.lang === 'vi' ? 'trống' : 'empty'}` : `${name}: ${now}`)
/** The lines of one change, or nothing when it does not fit into words here. */
function linesOf(box: Box, { of, was, now }: Pick<Change, 'of' | 'was' | 'now'>, many: boolean): string[] | undefined {
  if (of === 'row') {
    const a = was as Row | null, z = now as Row | null, table = box.one('table', (z ?? a)!.table); if (!table) return undefined
    const first = table.fields[0], name = first ? plain(box, table, (a ?? z)!, first) : ''
    if (!z || (z.bin && !a?.bin)) return [`− ${name}`]
    if (Object.keys({ ...a, ...z }).some((key) => !QUIET.has(key) && !same((a as Record<string, unknown> | null)?.[key], (z as unknown as Record<string, unknown>)[key]))) return undefined
    const lines = table.fields.filter((field) => !same(a?.values[field.id], z.values[field.id])).map((field) => about(box, field.name, plain(box, table, z, field).replace(/ \(row\/[\w-]+\)/g, ''), a ? plain(box, table, a, field).replace(/ \(row\/[\w-]+\)/g, '') : ''))
    return a && (many || !lines.length) ? [name, ...lines] : lines
  }
  if (of === 'message' && now && !was) return [(now as Message).words]
  if (of === 'remark' && now && !was) return [(now as Remark).words]
  if (of === 'turn' && now) return [(now as Turn).words ?? '']
  if (of === 'bill' && now && !was) { const one = now as Bill; return one.lines.map((each) => `${each.count} × ${each.words}`) }
  if (of === 'day' && !now) return [`− ${(was as Day).title}`]
  if ((of === 'doc' || of === 'file' || of === 'folder') && (!now || ((now as Doc).bin && !(was as Doc | null)?.bin))) return [`− ${(was as { title?: string; name?: string }).title ?? (was as { name?: string }).name ?? ''}`]
  if (of === 'notice' && now && !was) return [(now as Notice).words]
  // Whose a talk is and when it was last written in goes along with the words. What stands open for the customer to see does not.
  if (of === 'thread' && was && now) return (['page', 'row', 'papers', 'who'] as const).some((key) => !same((was as Thread)[key], (now as Thread)[key])) ? undefined : []
  return undefined
}
/** All of a proposal as lines. Nothing: it is too much for a card, or not to be told in words. */
export function tells(box: Box, changes: readonly Pick<Change, 'of' | 'was' | 'now'>[]): string[] | undefined {
  const out: string[] = []
  for (const one of changes) { const lines = linesOf(box, one, changes.length > 1); if (!lines) return undefined; out.push(...lines) }
  return out.length > LINES || out.some((one) => one.length > LONG) ? undefined : out
}

/** The same thing always reads the same, in whatever order it was written down. */
const canon = (one: unknown): unknown => (Array.isArray(one) ? one.map(canon) : one && typeof one === 'object' ? Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined).sort(([a], [z]) => (a < z ? -1 : 1)).map(([key, value]) => [key, canon(value)])) : one)
/** What goes on beside the question and is no part of it: who else has said yes, who is in the room, how far an agent has read. */
const BESIDE: Partial<Record<Kind, string[]>> = { deed: ['yes'], day: ['says', 'notes'], doc: ['seen'], case: ['drafts'], job: ['held', 'lines', 'steps', 'cost'], thread: ['read'], room: ['read', 'hush'] }
const part = (of: Kind, item: object): unknown => (of === 'person' ? { id: (item as Person).id, lit: (item as Person).lit, gifts: (item as Person).gifts } : Object.fromEntries(Object.entries(item).filter(([key]) => !BESIDE[of]?.includes(key))))
/** All that a yes would be said to: the things themselves, as they stand. Nothing: this cannot be told, so nothing is answered from outside. */
export function wholeOf(box: Pick<Box, 'one'>, ask: Pick<Ask, 'id' | 'whole'>): string | undefined {
  const names = new Set([ask.id, ...ask.id.split(' ')]), those = ask.whole ?? KINDS.flatMap((of) => [...names].flatMap((id) => { const one = box.one(of, id); return one ? [[of, one] as [Kind, object]] : [] }))
  return those.length ? JSON.stringify(canon(those.map(([of, one]) => [of, part(of, one)]))) : undefined
}
