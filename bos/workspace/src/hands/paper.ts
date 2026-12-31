// origin: siso build. A page as plain lines an agent can read and write back: `write()` in docs/write.ts the other way round.
import type { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import type { Doc } from '../base/model.ts'
import { write, type Block } from '../docs/door.ts'

type Bit = { type: string; text?: string; href?: string; styles?: Record<string, unknown>; props?: { of: string; id: string }; content?: Bit[] }
const bits = (box: Box, content: unknown): string => (Array.isArray(content) ? (content as Bit[]) : []).map((bit) => (bit.type === 'mention' && bit.props ? `@[${bit.props.of}:${bit.props.id}](${nameOf(box)(bit.props.of, bit.props.id)})` : bit.type === 'link' ? `${bits(box, bit.content)} (${bit.href})` : bit.styles?.code ? `\`${bit.text}\`` : bit.styles?.bold ? `**${bit.text}**` : bit.text ?? '')).join('')
const cells = (box: Box, content: unknown) => ((content as { rows?: { cells: unknown[] }[] })?.rows ?? []).map((row) => row.cells.map((cell) => bits(box, Array.isArray(cell) ? cell : (cell as { content?: unknown })?.content)).join(' | ')).join('\n')
/** What `write` cannot make again: a page that holds one is added to or changed line by line, never written over. */
const KEPT = new Set(['table', 'image', 'video', 'audio', 'file', 'codeBlock', 'board'])
export function lineOf(box: Box, block: Block): string {
  const said = bits(box, block.content), props = block.props ?? {}
  switch (block.type) {
    case 'heading': return `${'#'.repeat(Number(props.level ?? 1))} ${said}`
    case 'bulletListItem': case 'toggleListItem': return `- ${said}`
    case 'numberedListItem': return `1. ${said}`
    case 'checkListItem': return `[${props.checked ? 'x' : ' '}] ${said}`
    case 'quote': return `> ${said}`
    case 'divider': return '---'
    case 'callout': { const [icon = 'Lightbulb', tone = 'info'] = String(props.icon ?? '').split(':'); return `! ${tone} ${icon} | ${said}` }
    case 'page': return `::page ${props.doc}`
    case 'number': return `::card ${props.card}`
    case 'view': return `::view ${props.table} ${props.view}`
    case 'table': return cells(box, block.content)
    default: return KEPT.has(block.type) ? `(${block.type}${props.name ? `: ${props.name}` : ''})` : said
  }
}
export const paper = (box: Box, body: unknown[], deep = 0): string => (body as Block[]).map((block) => `${'  '.repeat(deep)}${lineOf(box, block)}${block.children?.length ? `\n${paper(box, block.children, deep + 1)}` : ''}`).join('\n')
/** A name after a mention is only there to be read. */
export const fromPaper = (words: string): Block[] => write(words.replace(/(@\[\w+:[^\]]+\])\([^)]*\)/g, '$1'))
export const holdsMore = (doc: Doc) => (doc.body as Block[]).some((block) => KEPT.has(block.type))
/** The one line that holds these words, written anew; null when none does, or several. */
export function reline(body: unknown[], box: Box, find: string, put: string): Block[] | null {
  let met = 0
  const walk = (blocks: Block[]): Block[] => blocks.flatMap((block) => {
    const children = block.children?.length ? walk(block.children) : block.children
    if (!lineOf(box, block).includes(find) || KEPT.has(block.type)) return [children === block.children ? block : { ...block, children }]
    met += 1
    const [first, ...more] = fromPaper(lineOf(box, block).replace(find, () => put))
    return first ? [{ ...first, id: block.id, ...(children?.length ? { children } : {}) }, ...more] : children ?? []
  })
  const next = walk(body as Block[])
  return met === 1 ? next : null
}
