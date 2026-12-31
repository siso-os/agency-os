// origin: siso build. Some writing that is only read: a version, a piece of another page. The same HTML as on the web and on paper (html.ts).
import { useMemo } from 'react'
import { useBox } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { factHref, readFact } from '../base/facts.ts'
import { hrefOf, nameOf, type On } from '../base/links.ts'
import { to } from '../base/words.ts'
import { htmlOf, safe, type Shown } from './html.ts'
import { useKept } from './use-sheet.ts'
import type { Block } from './write.ts'
import './sheet.css'

const NOTHING: Block[] = []
/** A heading with all that stands under it, one block, or the whole page. */
export function pieceOf(body: Block[], id: string): Block[] {
  if (!id) return body
  const at = body.findIndex((one) => one.id === id), head = body[at]
  if (!head) return body.map((one) => pieceOf(one.children ?? NOTHING, id)).find((one) => one.length) ?? NOTHING
  if (head.type !== 'heading' || head.children?.length) return [head]
  const level = Number(head.props?.level ?? 1), end = body.findIndex((one, n) => n > at && one.type === 'heading' && Number(one.props?.level ?? 1) <= level)
  return body.slice(at, end < 0 ? undefined : end)
}
export function shownIn(box: Box, files: ReadonlyMap<string, string>, deep = 0): Shown {
  const link = (href: string, name: string) => `<a href="${safe(href)}"><b>${safe(name)}</b></a>`
  return {
    name: nameOf(box), file: (url) => files.get(url),
    href: (of, id) => { if (of === 'day') return undefined; const fact = of === 'fact' ? readFact(id) : null; return fact ? factHref(box, fact) : of === 'fact' ? undefined : hrefOf(box, { of, id } as On) },
    part: ({ type, props = {} }) => {
      if (type === 'view') { const table = box.one('table', String(props.table)); return table ? link(to('tables', table.id), table.name) : '' }
      if (type === 'number') { const card = box.one('card', String(props.card)); return card ? link(to('numbers', 'card', card.id), nameOf(box)('card', card.id)) : '' }
      if (type === 'board') { const board = box.one('board', String(props.board)); return board ? link(to('boards', board.id), board.title) : '' }
      const doc = box.one('doc', String(props.doc)); if (!doc || doc.bin) return ''
      return `${link(to('docs', doc.id), doc.title)}${type === 'part' && !deep ? htmlOf(pieceOf(doc.body as Block[], String(props.block ?? '')), shownIn(box, files, 1)) : ''}`
    },
  }
}
export function Sheet({ blocks, className }: { blocks: Block[]; className?: string }) {
  const box = useBox(), files = useKept(blocks), html = useMemo(() => htmlOf(blocks, shownIn(box, files)), [blocks, box, files])
  return <div className={['ws-p', className].filter(Boolean).join(' ')} dangerouslySetInnerHTML={{ __html: html }} />
}
