// origin: siso build. Finding words in a page and putting others in their place, however they are written: half bold, over a mention, in a list.
import type { Bit, Block } from './write.ts'

/** One letter of a line. `fixed`: it is inside a link or a mention, which is found and never changed. */
interface Cell { letter: string; bit: Bit; first: boolean; fixed: boolean }
const cells = (line: unknown): Cell[] => (Array.isArray(line) ? (line as Bit[]) : []).flatMap((bit): Cell[] => { const text = bit.type === 'text' ? bit.text : bit.type === 'link' ? bit.content.map((one) => one.text).join('') : '\uFFFC'; return [...text].map((letter, n) => ({ letter, bit, first: !n, fixed: bit.type !== 'text' })) })
export interface Spot { block: string; from: number; to: number; fixed: boolean }
const low = (word: string, caps: boolean) => (caps ? word : word.toLowerCase())
export function spots(body: unknown[], find: string, caps = false): Spot[] {
  const asked = [...find].map((one) => low(one, caps))
  if (!asked.length) return []
  return (body as Block[]).flatMap((block) => {
    const line = cells(block.content), out: Spot[] = []
    for (let n = 0; n + asked.length <= line.length; n++) if (asked.every((one, i) => low(line[n + i]!.letter, caps) === one)) { out.push({ block: block.id, from: n, to: n + asked.length, fixed: line.slice(n, n + asked.length).some((one) => one.fixed) }); n += asked.length - 1 }
    return [...out, ...spots(block.children ?? [], find, caps)]
  })
}
/** The page with other words in those places. They are written as the first letter they replace was. */
export function swapped(body: unknown[], some: Spot[], put: string): Block[] {
  return (body as Block[]).map((block) => {
    const mine = some.filter((one) => one.block === block.id && !one.fixed), children = block.children?.length ? swapped(block.children, some, put) : block.children
    if (!mine.length) return children === block.children ? block : { ...block, children }
    const content = cells(block.content).reduce<Bit[]>((out, { letter, bit, first, fixed }, n) => {
      const spot = mine.find((one) => n >= one.from && n < one.to), text = spot ? (n === spot.from ? put : '') : letter
      if (fixed) { if (first) out.push(bit as Bit); return out }
      const last = out.at(-1), from = bit as Extract<Bit, { type: 'text' }>
      if (last?.type === 'text' && JSON.stringify(last.styles) === JSON.stringify(from.styles)) out[out.length - 1] = { ...last, text: last.text + text }; else if (text) out.push({ ...from, text })
      return out
    }, [])
    return { ...block, content, ...(children ? { children } : {}) }
  })
}
