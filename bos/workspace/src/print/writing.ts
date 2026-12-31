// origin: siso build. A page of writing, as the lines of a paper: headings, points, steps, boxes to tick, tables, pictures. What only lives on a
// screen (a film, a sound, a board) stands there by its name. Pure.
import type { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { address, hostOf } from '../docs/html.ts'
import type { Block as Written } from '../docs/door.ts'
import type { Bit, Block, Cell } from './sheet.ts'

interface Raw { type?: string; text?: string; href?: string; styles?: Record<string, unknown>; props?: { of?: string; id?: string }; content?: unknown }
const bitsOf = (content: unknown, name: (of: string, id: string) => string, href?: string): Bit[] => (Array.isArray(content) ? (content as Raw[]) : []).flatMap((bit): Bit[] => {
  if (bit.type === 'link') return bitsOf(bit.content, name, address(bit.href))
  if (bit.type === 'mention') { const said = name(String(bit.props?.of), String(bit.props?.id)); return said ? [{ text: said, bold: true }] : [] }
  const { bold, italic, strike, code } = bit.styles ?? {}
  return bit.text ? [{ text: bit.text, ...(bold ? { bold: true } : {}), ...(italic ? { slant: true } : {}), ...(strike ? { strike: true } : {}), ...(code ? { code: true } : {}), ...(href ? { href } : {}) }] : []
})
const plain = (bits: Bit[]) => bits.map((one) => one.text).join('')

export function writing(box: Pick<Box, 'one' | 'all'>, body: Written[]): Block[] {
  const name = nameOf(box as Box)
  const walk = (blocks: Written[], deep: number): Block[] => {
    let n = 0
    return blocks.flatMap((block): Block[] => {
      const props = block.props ?? {}, bits = bitsOf(block.content, name), kids = (more: number) => walk(block.children ?? [], deep + more), line = (more: Partial<Extract<Block, { is: 'words' }>> = {}): Block => ({ is: 'words', bits, ...(deep ? { deep } : {}), ...more })
      n = block.type === 'numberedListItem' ? (n || (Number(props.start) || 1) - 1) + 1 : 0
      switch (block.type) {
        case 'heading': return [{ is: 'words', bits, as: Math.min(3, Math.max(1, Number(props.level) || 1)) as 1 | 2 | 3 }, ...kids(0)]
        case 'bulletListItem': case 'toggleListItem': return [line({ mark: '•' }), ...kids(1)]
        case 'numberedListItem': return [line({ mark: `${n}.` }), ...kids(1)]
        case 'checkListItem': return [line({ mark: props.checked ? '[x]' : '[ ]' }), ...kids(1)]
        case 'quote': return [line({ as: 'quote' }), ...kids(1)]
        case 'codeBlock': return [line({ as: 'code', bits: [{ text: plain(bits) }] })]
        case 'divider': return [{ is: 'rule' }]
        case 'columns': case 'column': return kids(0)
        case 'table': { const { rows = [], headerRows = 0 } = (block.content ?? {}) as unknown as { rows?: { cells: unknown[] }[]; headerRows?: number }, cells = rows.map((row) => row.cells.map((cell): Cell => ({ text: plain(bitsOf(Array.isArray(cell) ? cell : (cell as { content?: unknown }).content, name)) }))), first = headerRows ? cells.shift() : undefined; return cells.length || first ? [{ is: 'rows', cols: (first ?? cells[0] ?? []).map((one) => ({ name: first ? one.text : '' })), rows: cells }] : [] }
        case 'image': return [...(props.url ? [{ is: 'picture' as const, url: String(props.url), ...(Number(props.previewWidth) > 0 ? { wide: Math.round(Number(props.previewWidth) * 0.65) } : {}) }] : []), ...(props.caption ? [line({ bits: [{ text: String(props.caption) }], as: 'small' })] : [])]
        case 'file': case 'video': case 'audio': { const said = String(props.name || props.caption || ''); return said ? [line({ bits: [{ text: said }], as: 'small' })] : [] }
        case 'card': { const to = address(props.url); return to ? [line({ bits: [{ text: String(props.title || hostOf(to)), href: to }] })] : [] }
        case 'page': case 'board': case 'view': case 'number': case 'part': { const of = { page: 'doc', part: 'doc', board: 'board', view: 'table', number: 'card' }[block.type]!, id = String(props[{ page: 'doc', part: 'doc', board: 'board', view: 'table', number: 'card' }[block.type]!]), said = of === 'board' ? box.one('board', id)?.title : of === 'table' ? box.one('table', id)?.name : name(of, id); return said ? [line({ bits: [{ text: said, bold: true }] })] : [] }
        default: return bits.length ? [line(), ...kids(1)] : kids(0)
      }
    })
  }
  return walk(body, 0)
}
