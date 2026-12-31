// origin: siso build. What a page can hold beyond writing: a note in a colour, a mention that is always up to date, a page inside
// the page, a live table, and a whiteboard. Add a block of your own here and give it a line in the slash menu (editor.tsx).
import { Suspense, useState } from 'react'
import { ArrowUpRight, Bookmark, CornerDownRight, FileText, Files } from 'lucide-react'
import { BlockNoteSchema, createPageBreakBlockSpec, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs } from '@blocknote/core'
import { createReactBlockSpec, createReactInlineContentSpec } from '@blocknote/react'
import { SkeletonText } from '@siso-blocks/bos/ui'
import { late } from '../base/late.ts'
import { useAll, useBox, useOne } from '../base/box.ts'
import { Glyph, TONE, readGlyph } from '../base/glyph.tsx'
import { Ground, PickIcon } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { LinkCard } from '../links/links.tsx'
import { address } from './html.ts'
import { Mention } from './mention.tsx'
import { shown } from './pages.ts'
import { Sheet, pieceOf } from './sheet.tsx'
import { linesOf, type Block } from './write.ts'

const LiveView = late(() => import('../tables/embed.tsx').then((all) => ({ default: all.LiveView })))
const LiveCard = late(() => import('../numbers/card.tsx').then((all) => ({ default: all.LiveCard })))
const LiveBoard = late(() => import('../boards/embed.tsx').then((all) => ({ default: all.LiveBoard })))
const useT = words({ untitled: 'Untitled', icon: 'Icon and colour', noPage: 'This page was thrown away', pick: 'Choose a page', whole: 'The whole page', piece: 'That piece is not there any more', other: 'Show another piece', address: 'https://' }, { untitled: 'Chưa đặt tên', icon: 'Biểu tượng và màu', noPage: 'Trang này đã bị xoá', pick: 'Chọn trang', whole: 'Cả trang', piece: 'Phần đó không còn nữa', other: 'Hiện phần khác', address: 'https://' })

function PageCard({ id }: { id: string }) {
  const doc = useOne('doc', id), t = useT()
  if (!doc || doc.bin) return <p className="ws-page-link" data-gone="">{t.noPage}</p>
  return <a className="ws-page-link" href={`#/docs/${id}`} draggable={false}><Glyph icon={doc.icon} size={18} /><b>{doc.title || t.untitled}</b><Ground cover={doc.cover} icon={doc.icon ?? 'FileText'} at={doc.coverAt} /></a>
}
function Callout({ icon, onIcon, editable, words: at }: { icon: string; onIcon: (icon: string) => void; editable: boolean; words: (node: HTMLElement | null) => void }) {
  const t = useT()
  return <div className="ws-callout" style={TONE[readGlyph(icon).tone]}><span contentEditable={false}>{editable ? <PickIcon icon={icon} label={t.icon} onPick={onIcon} size={18} /> : <Glyph icon={icon} size={18} tile />}</span><p ref={at} /></div>
}
/** A heading with what is under it, or one block, out of another page. It is written there and stands in as many pages as want it. */
function Piece({ doc: id, block, here, onPick }: { doc: string; block: string; here: string; onPick?: (doc: string, block: string) => void }) {
  const box = useBox(), doc = useOne('doc', id), docs = useAll('doc'), t = useT(), [from, setFrom] = useState(''), body = (doc?.body ?? []) as Block[], piece = doc ? pieceOf(body, block) : []
  const lines = from ? linesOf(box.one('doc', from)?.body ?? []).filter((one) => one.text) : []
  const list = (close: () => void) => (from
    ? <PickList key={from} label={t.whole} items={[{ id: '', label: t.whole, mark: <FileText aria-hidden="true" /> }, ...lines.filter((one) => one.type === 'heading').concat(lines.filter((one) => one.type !== 'heading')).map((one) => ({ id: one.id, label: one.text.slice(0, 90), mark: one.type === 'heading' ? <Files aria-hidden="true" /> : <CornerDownRight aria-hidden="true" /> }))]} onPick={(one) => { onPick?.(from, one); setFrom(''); close() }} />
    : <PickList label={t.pick} items={shown(docs).filter((one) => one.id !== here).map((one) => ({ id: one.id, label: one.title || t.untitled, mark: <Glyph icon={one.icon} size={18} /> }))} onPick={setFrom} />)
  if (!id) return onPick ? <Pop label={t.pick} onOpen={() => setFrom('')} trigger={<button type="button" className="ws-block-ask"><Files aria-hidden="true" />{t.pick}</button>}>{list}</Pop> : null
  return (
    <div className="ws-piece">
      <header>{doc && !doc.bin ? <a href={to('docs', id)}><Glyph icon={doc.icon} size={16} />{doc.title || t.untitled}<ArrowUpRight aria-hidden="true" /></a> : <span>{t.noPage}</span>}{onPick ? <Pop label={t.other} onOpen={() => setFrom('')} align="end" trigger={<button type="button" aria-label={t.other} title={t.other}><Files aria-hidden="true" /></button>}>{list}</Pop> : null}</header>
      {doc && !doc.bin ? (piece.length ? <Sheet blocks={piece} /> : <p>{t.piece}</p>) : null}
    </div>
  )
}
function Linked({ url, title, onUrl }: { url: string; title: string; onUrl?: (url: string) => void }) {
  const t = useT(), found = address(url), [draft, setDraft] = useState(url)
  const keep = () => { const said = draft.trim(), to = address(/^[\w-]+(\.[\w-]+)+/.test(said) ? `https://${said}` : said); if (to) onUrl?.(to) }
  if (!found) return onUrl ? <label className="ws-block-ask"><Bookmark aria-hidden="true" /><input autoFocus inputMode="url" value={draft} placeholder={t.address} aria-label={t.address} onChange={(event) => setDraft(event.target.value)} onBlur={keep} onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); keep() } }} /></label> : null
  return <LinkCard url={found} title={title} stays />
}

const baseCheckRender = defaultBlockSpecs.checkListItem.implementation.render!
const checkListItem: typeof defaultBlockSpecs.checkListItem = {
  ...defaultBlockSpecs.checkListItem,
  implementation: {
    ...defaultBlockSpecs.checkListItem.implementation,
    render(block, editor) {
      const out = baseCheckRender.call(this, block, editor)
      const box = out.dom.querySelector<HTMLInputElement>("input[type='checkbox']")
      if (box) {
        const text = Array.isArray(block.content)
          ? block.content.map((part) => (typeof part === 'object' && part && 'text' in part && typeof part.text === 'string' ? part.text : '')).join('').trim()
          : ''
        box.setAttribute('aria-label', text || editor.dictionary.slash_menu.check_list.title)
      }
      return out
    },
  },
}

export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    checkListItem,
    callout: createReactBlockSpec({ type: 'callout', propSchema: { icon: { default: 'Lightbulb:info' } }, content: 'inline' }, { render: ({ block, editor, contentRef }) => <Callout icon={block.props.icon} editable={editor.isEditable} onIcon={(icon) => editor.updateBlock(block, { props: { icon } })} words={contentRef} /> })(),
    pageBreak: createPageBreakBlockSpec(),
    columns: createReactBlockSpec({ type: 'columns', propSchema: {}, content: 'none' }, { render: () => <i /> })(),
    column: createReactBlockSpec({ type: 'column', propSchema: {}, content: 'none' }, { render: () => <i /> })(),
    card: createReactBlockSpec({ type: 'card', propSchema: { url: { default: '' }, title: { default: '' } }, content: 'none' }, { render: ({ block, editor }) => <div className="ws-live" contentEditable={false}><Linked url={block.props.url} title={block.props.title} onUrl={editor.isEditable ? (url) => editor.updateBlock(block, { props: { url } }) : undefined} /></div> })(),
    part: createReactBlockSpec({ type: 'part', propSchema: { doc: { default: '' }, block: { default: '' }, here: { default: '' } }, content: 'none' }, { render: ({ block, editor }) => <div className="ws-live" contentEditable={false}><Piece doc={block.props.doc} block={block.props.block} here={block.props.here} onPick={editor.isEditable ? (doc, one) => editor.updateBlock(block, { props: { doc, block: one } }) : undefined} /></div> })(),
    page: createReactBlockSpec({ type: 'page', propSchema: { doc: { default: '' } }, content: 'none' }, { render: ({ block }) => <PageCard id={block.props.doc} /> })(),
    board: createReactBlockSpec({ type: 'board', propSchema: { board: { default: '' } }, content: 'none' }, { render: ({ block }) => <div className="ws-live" contentEditable={false}><Suspense fallback={<SkeletonText lines={5} />}><LiveBoard id={block.props.board} /></Suspense></div> })(),
    number: createReactBlockSpec({ type: 'number', propSchema: { card: { default: '' } }, content: 'none' }, { render: ({ block }) => <div className="ws-live" contentEditable={false} onKeyDown={(event) => { event.stopPropagation() }}><Suspense fallback={<SkeletonText lines={4} />}><LiveCard id={block.props.card} /></Suspense></div> })(),
    view: createReactBlockSpec({ type: 'view', propSchema: { table: { default: '' }, view: { default: '' } }, content: 'none' }, { render: ({ block, editor }) => <div className="ws-live" contentEditable={false} onKeyDown={(event) => event.stopPropagation()}><Suspense fallback={<SkeletonText lines={5} />}><LiveView table={block.props.table} view={block.props.view} onView={editor.isEditable ? (view) => editor.updateBlock(block, { props: { view } }) : undefined} /></Suspense></div> })(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    mention: createReactInlineContentSpec({ type: 'mention', propSchema: { of: { default: 'person' }, id: { default: '' } }, content: 'none' }, { render: ({ inlineContent }) => <Mention of={inlineContent.props.of} id={inlineContent.props.id} /> }),
  },
  styleSpecs: defaultStyleSpecs,
})
export type PageEditor = typeof schema.BlockNoteEditor
