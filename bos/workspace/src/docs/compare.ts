// origin: siso build. One page over another: what came and what went, word by word in a paragraph that was changed, whole where it is new or gone.
import { same } from '../base/merge.ts'
import type { Bit, Block } from './write.ts'

/** Words are marked with the styles `came` and `gone`, whole blocks with the prop `how`. */
const styled = (bit: Bit, how: 'came' | 'gone'): Bit => (bit.type === 'text' ? { ...bit, styles: { ...bit.styles, [how]: true } } : Object.assign({}, bit, { how }))
/** What both have, in order, and what only one has between it. */
function along<T>(was: T[], now: T[], is: (one: T) => string): { one: T; how?: 'came' | 'gone' }[] {
  const a = was.map(is), z = now.map(is), out: { one: T; how?: 'came' | 'gone' }[] = []
  let head = 0, tail = 0
  while (head < a.length && head < z.length && a[head] === z[head]) head += 1
  while (tail < a.length - head && tail < z.length - head && a[a.length - 1 - tail] === z[z.length - 1 - tail]) tail += 1
  const n = a.length - head - tail, m = z.length - head - tail, best = n * m > 1_000_000 ? null : Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  if (best) for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i]![j] = a[head + i] === z[head + j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!)
  for (let n = 0; n < head; n++) out.push({ one: now[n]! })
  for (let i = 0, j = 0; i < n || j < m;) {
    if (best && i < n && j < m && a[head + i] === z[head + j]) { out.push({ one: now[head + j]! }); i += 1; j += 1 }
    else if (i < n && (j >= m || !best || best[i + 1]![j]! >= best[i]![j + 1]!)) { out.push({ one: was[head + i]!, how: 'gone' }); i += 1 }
    else { out.push({ one: now[head + j]!, how: 'came' }); j += 1 }
  }
  for (let n = now.length - tail; n < now.length; n++) out.push({ one: now[n]! })
  return out
}
const wordsOf = (line: Bit[]): Bit[] => line.flatMap((bit): Bit[] => (bit.type === 'text' ? bit.text.split(/(\s+)/).filter(Boolean).map((text) => ({ ...bit, text })) : [bit]))
function line(was: Bit[], now: Bit[]): Bit[] {
  const all = along(wordsOf(was), wordsOf(now), (bit) => (bit.type === 'text' ? `${bit.text.trim() ? bit.text : ' '}${JSON.stringify(bit.styles)}` : JSON.stringify(bit)))
  // A space between two words that changed belongs to them: "a week late" went and "on time" came, not a row of torn pieces.
  const whole: typeof all = [], blank = (one?: { one: Bit; how?: string }) => !!one && !one.how && one.one.type === 'text' && !one.one.text.trim()
  for (let n = 0; n < all.length;) { if (!all[n]!.how) { whole.push(all[n++]!); continue } const run: typeof all = []; while (all[n]?.how || (blank(all[n]) && all[n + 1]?.how)) run.push(all[n++]!); whole.push(...(['gone', 'came'] as const).flatMap((how) => { const mine = run.filter((one) => !one.how || one.how === how); return mine.some((one) => one.how) ? mine.map(({ one }) => ({ one, how })) : [] })) }
  return whole.reduce<Bit[]>((out, { one, how }) => { const bit = how ? styled(one, how) : one, last = out.at(-1); if (last?.type === 'text' && bit.type === 'text' && same(last.styles, bit.styles)) out[out.length - 1] = { ...last, text: last.text + bit.text }; else out.push(bit); return out }, [])
}
/** Two makes of the same block: the editor writes out every property, a template only its own. */
const bare = (block: Block) => { const { textColor, backgroundColor, textAlignment, isToggleable: _t, start: _s, ...rest } = (block.props ?? {}) as Record<string, unknown>; return { type: block.type, props: { ...rest, ...(textColor && textColor !== 'default' ? { textColor } : {}), ...(backgroundColor && backgroundColor !== 'default' ? { backgroundColor } : {}), ...(textAlignment && textAlignment !== 'left' ? { textAlignment } : {}) }, content: Array.isArray(block.content) ? (block.content as Bit[]).filter((bit) => bit.type !== 'text' || bit.text) : block.content ?? [] } }
const empty = (block: Block) => block.type === 'paragraph' && !block.children?.length && Array.isArray(block.content) && !block.content.length
export function compare(was: Block[], now: Block[]): Block[] {
  const all = along(was.filter((one) => !empty(one)), now.filter((one) => !empty(one)), (one) => one.id)
  // Moved, it is one block gone and the same one come: shown once, where it is now.
  const there = new Map(now.map((one) => [one.id, one])), had = new Map(was.map((one) => [one.id, one]))
  return all.flatMap(({ one, how }): Block[] => {
    if (how === 'gone') return there.has(one.id) ? [] : [{ ...one, props: { ...one.props, how } }]
    const old = had.get(one.id)
    if (!old) return [{ ...one, props: { ...one.props, how: 'came' } }]
    const [a, z] = [bare(old), bare(one)], children = old.children?.length || one.children?.length ? compare(old.children ?? [], one.children ?? []) : []
    if (same(a, z)) return [{ ...one, children }]
    if (Array.isArray(a.content) && Array.isArray(z.content)) return [{ ...one, content: line(a.content as Bit[], z.content as Bit[]), children }]
    return [{ ...old, id: `${old.id}-`, children: [], props: { ...old.props, how: 'gone' } }, { ...one, children, props: { ...one.props, how: 'came' } }]
  })
}
/** How many words came and went: a version in two figures. */
export function weight(all: Block[]): { came: number; gone: number } {
  let came = 0, gone = 0
  const many = (text: string) => text.split(/\s+/).filter(Boolean).length
  for (const block of all) {
    const how = block.props?.how, inside = weight(block.children ?? []); came += inside.came; gone += inside.gone
    const n = (Array.isArray(block.content) ? block.content : []).map((bit) => [bit.type === 'text' ? many(bit.text) : 1, bit.type === 'text' ? bit.styles : (bit as { how?: string }).how ? { [(bit as unknown as { how: string }).how]: true } : {}] as const)
    for (const [words, styles] of n) { if (how === 'came' || styles.came) came += words; else if (how === 'gone' || styles.gone) gone += words }
    if (!n.length && how === 'came') came += 1; if (!n.length && how === 'gone') gone += 1
  }
  return { came, gone }
}
