// origin: siso build. A page as plain HTML: an older version, a part of it shown in another page, the page on the web. Everything a person
// wrote is escaped, an address is let through only when it is one, and nothing here can run.
import type { Block, Naming } from './write.ts'

export interface Shown {
  name: Naming
  /** Where a mention leads; nothing, and it is only words. */
  href?: (of: string, id: string) => string | undefined
  /** An address a picture or a file can be fetched from. */
  file?: (url: string) => string | undefined
  /** What is drawn for a table, a board, a page: HTML that is safe already. */
  part?: (block: Block) => string }
type Bit = { type: string; text?: string; href?: string; styles?: Record<string, unknown>; props?: { of: string; id: string }; content?: unknown; how?: string }
const MARKS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const safe = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, (one) => MARKS[one]!)
/** An address somebody may press. */
export const address = (url: unknown): string | undefined => { const said = String(url ?? '').trim(); return /^(https?:\/\/|mailto:|tel:)[^\s<>"']+$/i.test(said) ? said : undefined }
const TAGS = [['code', 'code'], ['bold', 'strong'], ['italic', 'em'], ['underline', 'u'], ['strike', 's'], ['came', 'ins'], ['gone', 'del']] as const, HUES = new Set(['gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'])
const hued = (styles: Record<string, unknown>) => ([['textColor', 'data-ink'], ['backgroundColor', 'data-wash']] as const).flatMap(([key, name]) => (HUES.has(String(styles[key])) ? [` ${name}="${styles[key]}"`] : [])).join('')
export function lineHtml(content: unknown, on: Shown): string {
  return (Array.isArray(content) ? (content as Bit[]) : []).map((bit) => {
    if (bit.type === 'link') { const to = address(bit.href), inside = lineHtml(bit.content, on); return to ? `<a href="${safe(to)}" rel="noopener noreferrer nofollow" target="_blank">${inside}</a>` : inside }
    if (bit.type === 'mention' && bit.props) { const { of, id } = bit.props, name = safe(on.name(of, id)), to = on.href?.(of, id), one = !name ? '' : to ? `<a class="ws-p-at" data-of="${safe(of)}" href="${safe(to)}">${name}</a>` : `<span class="ws-p-at" data-of="${safe(of)}">${name}</span>`; return bit.how === 'came' ? `<ins>${one}</ins>` : bit.how === 'gone' ? `<del>${one}</del>` : one }
    if (bit.type !== 'text') return ''
    const styles = bit.styles ?? {}, dress = hued(styles), words = safe(bit.text).replace(/\n/g, '<br>'), plain = dress ? `<span${dress}>${words}</span>` : words
    return TAGS.reduce((inside, [style, tag]) => (styles[style] ? `<${tag}>${inside}</${tag}>` : inside), plain)
  }).join('')
}
const LISTS: Record<string, string> = { bulletListItem: 'ul', numberedListItem: 'ol', checkListItem: 'ul' }
const table = (block: Block, on: Shown) => { const { rows = [], headerRows = 0, headerCols = 0 } = (block.content ?? {}) as unknown as { rows?: { cells: unknown[] }[]; headerRows?: number; headerCols?: number }; return `<div class="ws-p-table"><table>${rows.map((row, y) => `<tr>${row.cells.map((cell, x) => { const own = Array.isArray(cell) ? { content: cell, props: {} } : (cell as { content?: unknown; props?: { colspan?: number; rowspan?: number } }), tag = y < headerRows || x < headerCols ? 'th' : 'td', span = (['colspan', 'rowspan'] as const).flatMap((key) => (Number(own.props?.[key]) > 1 ? [` ${key}="${Number(own.props![key])}"`] : [])).join(''); return `<${tag}${span}>${lineHtml(own.content, on)}</${tag}>` }).join('')}</tr>`).join('')}</table></div>` }
function one(block: Block, on: Shown): string {
  const props = block.props ?? {}, said = lineHtml(block.content, on), how = props.how === 'came' || props.how === 'gone' ? ` data-how="${props.how}"` : '', dress = `${how} data-id="${safe(block.id)}"${hued(props)}${['center', 'right', 'justify'].includes(String(props.textAlignment)) ? ` data-align="${props.textAlignment}"` : ''}`
  const kids = block.children?.length ? htmlOf(block.children, on) : '', under = kids ? `<div class="ws-p-under">${kids}</div>` : '', file = (props.url && (on.file?.(String(props.url)) ?? address(props.url))) || ''
  switch (block.type) {
    case 'heading': { const level = Math.min(6, Math.max(1, Number(props.level) || 1)), tag = `h${Math.min(6, level + 1)}`; return props.isToggleable ? `<details open${dress}><summary><${tag} data-level="${level}">${said}</${tag}></summary>${kids}</details>` : `<${tag} data-level="${level}"${dress}>${said}</${tag}>${under}` }
    case 'bulletListItem': case 'numberedListItem': return `<li${dress}>${said}${kids}</li>`
    case 'checkListItem': return `<li data-done="${props.checked === true}"${dress}><i aria-hidden="true"></i><div>${said}${kids}</div></li>`
    case 'toggleListItem': return `<details open${dress}><summary>${said}</summary>${kids}</details>`
    case 'quote': return `<blockquote${dress}>${said}</blockquote>${under}`
    case 'divider': return `<hr${dress}>`
    case 'pageBreak': return `<hr class="ws-p-break"${dress}>`
    case 'codeBlock': return `<pre${dress}><code>${safe((Array.isArray(block.content) ? (block.content as Bit[]) : []).map((bit) => bit.text ?? '').join(''))}</code></pre>`
    case 'callout': return `<div class="ws-p-note" data-tone="${/:(action|info|ok|warn|crit)$/.exec(String(props.icon ?? ''))?.[1] ?? 'neutral'}"${dress}><p>${said}</p>${kids}</div>`
    case 'columns': return `<div class="ws-p-columns"${dress}>${kids}</div>`
    case 'column': return `<div${dress}>${kids}</div>`
    case 'table': return `<div${dress}>${table(block, on)}</div>`
    case 'image': return file ? `<figure${dress}><img src="${safe(file)}" alt="${safe(props.caption || props.name)}" loading="lazy"${Number(props.previewWidth) > 0 ? ` style="width:${Math.round(Number(props.previewWidth))}px"` : ''}>${props.caption ? `<figcaption>${safe(props.caption)}</figcaption>` : ''}</figure>` : ''
    case 'video': return file ? `<figure${dress}><video src="${safe(file)}" controls preload="metadata"></video></figure>` : ''
    case 'audio': return file ? `<figure${dress}><audio src="${safe(file)}" controls preload="none"></audio></figure>` : ''
    case 'file': return file ? `<p${dress}><a class="ws-p-file" href="${safe(file)}">${safe(props.name || props.url)}</a></p>` : ''
    case 'card': { const to = address(props.url); return to ? `<a class="ws-p-card" href="${safe(to)}" rel="noopener noreferrer nofollow" target="_blank"${dress}><b>${safe(props.title || hostOf(to))}</b><span>${safe(hostOf(to))}</span></a>` : '' }
    case 'page': case 'view': case 'number': case 'board': case 'part': { const drawn = on.part?.(block) ?? ''; return drawn ? `<div class="ws-p-part"${dress}>${drawn}</div>` : '' }
    default: return said || kids ? `<p${dress}>${said}</p>${under}` : '<p class="ws-p-gap"></p>'
  }
}
export const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, '') } catch { return url } }
export function htmlOf(blocks: Block[], on: Shown): string {
  let out = '', open = ''
  for (const block of blocks) {
    const list = LISTS[block.type] ?? '', kind = list && `${list}${block.type === 'checkListItem' ? ' class="ws-p-ticks"' : ''}`
    if (kind !== open) { if (open) out += `</${open.slice(0, 2)}>`; if (kind) { const start = Number(block.props?.start); out += `<${kind}${list === 'ol' && start > 1 ? ` start="${start}"` : ''}>` } open = kind }
    out += one(block, on)
  }
  return open ? `${out}</${open.slice(0, 2)}>` : out
}
