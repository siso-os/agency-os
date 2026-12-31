// origin: siso build. A page as Markdown, to copy or to save. What Markdown has no word for (a note, a live table) is said in the nearest there is.
import type { Block, Naming } from './write.ts'

type Bit = { type: string; text?: string; href?: string; styles?: Record<string, unknown>; props?: { of: string; id: string }; content?: unknown }
/** An address inside `(…)`: one with a space stands in angle brackets, and a line cannot break in it. */
export function linkTo(url: string): string { const said = url.replace(/[\t\n\r]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`); return / /.test(said) ? `<${said.replace(/[<>]/g, '\\$&')}>` : said.replace(/[()]/g, '\\$&') }
/** `** word**` is not bold: the spaces go outside. */
export function wrapped(text: string, mark: string): string { const [, before = '', words = '', after = ''] = /^(\s*)([\s\S]*?)((?:\s|\\\n)*)$/.exec(text) ?? []; return words ? `${before}${mark}${words}${mark}${after}` : text }
const plain = (text: string) => text.replace(/[\\`*_[\]<~]/g, '\\$&')
const line = (content: unknown, name: Naming): string => (Array.isArray(content) ? (content as Bit[]) : []).map((bit) => {
  if (bit.type === 'link') return `[${line(bit.content, name)}](${linkTo(bit.href ?? '')})`
  if (bit.type === 'mention' && bit.props) return plain(name(bit.props.of, bit.props.id))
  const { bold, italic, strike, code } = bit.styles ?? {}, text = bit.text ?? ''
  if (code) { const fence = text.includes('`') ? '``' : '`'; return wrapped(text, fence) }
  return [[italic, '*'], [bold, '**'], [strike, '~~']].reduce((said, [on, mark]) => (on ? wrapped(said, String(mark)) : said), plain(text)).replace(/\n/g, '\\\n')
}).join('')
/** A paragraph that begins like a list or a heading is none. */
const calm = (text: string) => text.replace(/^(\s*)(#{1,6}\s|[-+]\s|>\s|\d+[.)]\s)/, (_, space: string, mark: string) => `${space}${mark.replace(/^(\d+)/, '$1\\').replace(/^([#>+-])/, '\\$1')}`)
const cell = (content: unknown, name: Naming) => line(Array.isArray(content) ? content : (content as { content?: unknown })?.content, name).replace(/\|/g, '\\|').replace(/\\?\n/g, '<br>')
function said(block: Block, name: Naming, n: number): string {
  const props = block.props ?? {}, words = line(block.content, name)
  switch (block.type) {
    case 'heading': return `${'#'.repeat(Math.min(6, Number(props.level) || 1))} ${words}`
    case 'bulletListItem': case 'toggleListItem': return `- ${words}`
    case 'numberedListItem': return `${n}. ${words}`
    case 'checkListItem': return `- [${props.checked ? 'x' : ' '}] ${words}`
    case 'quote': case 'callout': return words.split('\n').map((one) => `> ${one}`).join('\n')
    case 'divider': case 'pageBreak': return '---'
    case 'codeBlock': return `\`\`\`${props.language && props.language !== 'text' ? props.language : ''}\n${(Array.isArray(block.content) ? (block.content as Bit[]) : []).map((bit) => bit.text ?? '').join('')}\n\`\`\``
    case 'image': return props.url ? `![${plain(String(props.caption || props.name || ''))}](${linkTo(String(props.url))})` : ''
    case 'video': case 'audio': case 'file': case 'card': return props.url ? `[${plain(String(props.title || props.name || props.url))}](${linkTo(String(props.url))})` : ''
    case 'page': return plain(name('doc', String(props.doc)))
    case 'view': return plain(name('table', String(props.table)))
    case 'number': return plain(name('card', String(props.card)))
    case 'board': return plain(name('board', String(props.board)))
    case 'part': return plain(name('doc', String(props.doc)))
    case 'columns': case 'column': return ''
    case 'table': { const rows = ((block.content as unknown as { rows?: { cells: unknown[] }[] })?.rows ?? []).map((row) => `| ${row.cells.map((one) => cell(one, name)).join(' | ')} |`); return rows.length ? [rows[0], `|${' --- |'.repeat(((block.content as unknown as { rows: { cells: unknown[] }[] }).rows[0]!.cells).length)}`, ...rows.slice(1)].join('\n') : '' }
    default: return calm(words)
  }
}
const LIST = new Set(['bulletListItem', 'numberedListItem', 'checkListItem', 'toggleListItem'])
export function markdown(blocks: Block[], name: Naming, deep = ''): string {
  let n = 0, out = '', last: Block | undefined
  for (const block of blocks) {
    n = block.type === 'numberedListItem' ? n + 1 : 0
    const words = said(block, name, n || 1), listed = LIST.has(block.type), more = listed ? `${deep}${block.type === 'numberedListItem' ? '   ' : '  '}` : deep, kids = block.children?.length ? markdown(block.children, name, more) : ''
    if (words || kids) { if (last) out += listed && LIST.has(last.type) && last.type === block.type ? '\n' : '\n\n'; out += [words && words.split('\n').map((one) => `${deep}${one}`).join('\n'), kids].filter(Boolean).join(listed ? '\n' : '\n\n'); last = block }
  }
  return out
}
export const pageMarkdown = (title: string, blocks: Block[], name: Naming) => `${title ? `# ${plain(title)}\n\n` : ''}${markdown(blocks, name)}\n`
/** What a file is called: the page's own name, without what a disk will not take. */
export const fileName = (title: string) => (title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'page')
