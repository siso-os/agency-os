// origin: siso build. The writing itself. BlockNote (MPL-2.0) is the engine, taken from npm so its fixes keep coming; what a page
// can hold is blocks.tsx, how it looks is workspace.css. "/" adds, "@" mentions, "#" to start a line makes a heading.
import { useMemo, type ReactElement } from 'react'
import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core/extensions'
import { en, vi } from '@blocknote/core/locales'
import { SuggestionMenuController, FormattingToolbarController, FormattingToolbar, getDefaultReactSlashMenuItems, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext, useCreateBlockNote, type DefaultReactSuggestionItem, type SuggestionMenuProps } from '@blocknote/react'
import { BlockNoteView } from '@blocknote/ariakit'
import { Activity, Bookmark, CalendarDays, ChartNoAxesCombined, Columns3, Files, FileText, MessageSquarePlus, Palette, Scissors, StickyNote, Table2 } from 'lucide-react'
import { usePageMode } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { factId, factName, factsFor } from '../base/facts.ts'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { titleOf } from '../numbers/names.ts'
import { newId } from '../base/model.ts'
import { dayStart, fold, go, when, words } from '../base/words.ts'
import { live as liveBoards, makeBoard } from '../boards/making.ts'
import { Beside } from './beside.tsx'
import { schema, type PageEditor } from './blocks.tsx'
import { Carets } from '../live/marks.tsx'
import { inColumn } from './columns.ts'
import { keepAddress, pasteAddress } from './paste.ts'
import { readyName, readyPage, starters } from './starters.ts'
import { Review } from './review.tsx'
import { makeDoc } from './pages.ts'
import { readableDocs } from './readable.ts'
import { nameFromPaste, useCaretSaid, useKeep, useReady } from './use-editor.ts'
import type { SafeSaveStatus } from '../base/safe-save.ts'
import './editor.css'

const useT = words(
  { blank: 'Write, or press / for more', writing: 'The writing', heading: 'Heading', callout: 'Note', calloutLine: 'Something to notice, in a colour', page: 'Page', pageLine: 'A new page inside this one', live: 'Live table', liveLine: 'Rows of a table, always up to date', board: 'Whiteboard', boardLine: 'A new board, shown in this page', boardOld: 'A board, as it is now', boards: 'Whiteboards', numbers: 'Numbers', ours: 'Workspace', people: 'People', pages: 'Pages', rows: 'Rows', days: 'Days', today: 'Today', tomorrow: 'Tomorrow', nextWeek: 'In a week', facts: 'Live values', two: 'Two columns', three: 'Three columns', columnsLine: 'Side by side', part: 'Piece of another page', partLine: 'Written there, shown here too', card: 'Link card', cardLine: 'An address, large enough to press', cut: 'Page break', cutLine: 'What follows starts on a new sheet of paper', make: 'New page called', none: 'Nothing matches', remark: 'Comment' },
  { numbers: 'Số liệu', writing: 'Nội dung', blank: 'Viết, hoặc nhấn / để thêm', heading: 'Tiêu đề', callout: 'Ghi chú', calloutLine: 'Điều cần chú ý, có màu', page: 'Trang', pageLine: 'Một trang mới bên trong trang này', live: 'Bảng trực tiếp', liveLine: 'Các dòng của bảng, luôn cập nhật', board: 'Bảng trắng', boardLine: 'Một bảng mới, hiện trong trang này', boardOld: 'Bảng như hiện tại', boards: 'Bảng trắng có sẵn', ours: 'Không gian làm việc', people: 'Người', pages: 'Trang', rows: 'Dòng', days: 'Ngày', today: 'Hôm nay', tomorrow: 'Ngày mai', nextWeek: 'Một tuần nữa', facts: 'Giá trị trực tiếp', two: 'Hai cột', three: 'Ba cột', columnsLine: 'Đặt cạnh nhau', part: 'Một phần của trang khác', partLine: 'Viết ở trang kia, hiện cả ở đây', card: 'Thẻ liên kết', cardLine: 'Một địa chỉ, đủ lớn để nhấn', cut: 'Ngắt trang', cutLine: 'Phần sau in sang tờ mới', make: 'Trang mới tên', none: 'Không có kết quả', remark: 'Bình luận' },
)

function Menu({ items, selectedIndex, onItemClick }: SuggestionMenuProps<DefaultReactSuggestionItem>) {
  const t = useT()
  return (
    <div className="ws-slash" role="listbox">
      {items.map((item, index) => <div key={`${item.group}${item.title}${index}`} role="presentation">
        {item.group && item.group !== items[index - 1]?.group ? <p>{item.group}</p> : null}
        <button type="button" role="option" id={`bn-suggestion-menu-item-${index}`} aria-selected={index === selectedIndex} ref={(at) => { if (at && index === selectedIndex) at.scrollIntoView({ block: 'nearest' }) }} onMouseDown={(event) => event.preventDefault()} onClick={() => onItemClick?.(item)}><i>{item.icon}</i><span>{item.title}{item.subtext ? <small>{item.subtext}</small> : null}</span>{item.badge ? <kbd>{item.badge}</kbd> : null}</button>
      </div>)}
      {items.length ? null : <p>{t.none}</p>}
    </div>
  )
}
function RemarkButton({ onRemark }: { onRemark: (quote: string, block?: string) => void }) {
  const Parts = useComponentsContext()!, editor = useBlockNoteEditor(), t = useT()
  return <Parts.FormattingToolbar.Button className="bn-button" mainTooltip={t.remark} label={t.remark} icon={<MessageSquarePlus size={16} />} onClick={() => onRemark(editor.getSelectedText(), editor.getTextCursorPosition().block.id)} />
}

export interface PageEditorProps { of?: 'doc' | 'row'; id: string; body: unknown[]; readOnly?: boolean; /** Nothing typed here goes into the page: whoever shows it keeps it. */ apart?: boolean; canWrite?: () => boolean; onSaveState?: (status: SafeSaveStatus) => void; onRetry?: (retry: () => void) => void; onRemark?: (quote: string, block?: string) => void; onReady?: (editor: PageEditor) => void }
export default function Editor({ of = 'doc', id, body, readOnly, apart, canWrite, onSaveState, onRetry, onRemark, onReady }: PageEditorProps): ReactElement {
  const box = useBox(), t = useT(), lang = useHouse().lang, mode = usePageMode()
  const words = useMemo(() => { const all = lang === 'vi' ? vi : en; return { ...all, placeholders: { ...all.placeholders, default: t.blank, emptyDocument: t.blank } } }, [lang, t])
  const also = useOne(of, id)?.also
  const editor = useCreateBlockNote({
    schema, dictionary: words, initialContent: body.length ? (body as never) : undefined, tables: { splitCells: true, cellBackgroundColor: true, headers: true }, domAttributes: { editor: { 'aria-label': t.writing } },
    pasteHandler: ({ event, editor: on, defaultPasteHandler }) =>
      pasteAddress(on, box, event.clipboardData?.getData('text/plain')) || defaultPasteHandler(),
    // A picture dropped on the page is kept with the workspace's files, and stays in this page if the source keeps no files.
    uploadFile: async (file: File) => { if (!box.source.keepFile) return URL.createObjectURL(file); const kept = newId(); await box.source.keepFile(kept, file); box.put('file', { id: kept, name: file.name, folder: null, type: file.type, size: file.size, by: box.me, at: Date.now() }); return `kept:${kept}` },
    resolveFileUrl: async (url: string) => { if (!url.startsWith('kept:')) return url; const file = await box.source.openFile?.(url.slice(5)); return file ? URL.createObjectURL(file) : '' },
  }, [id, lang])
  useKeep(editor, of, apart ? '' : id, !!readOnly, { canWrite, onState: onSaveState, onRetry }); useReady(editor, onReady); useCaretSaid(editor, of, !!readOnly || !!apart)

  const slash = async (asked: string) => {
    const own: DefaultReactSuggestionItem[] = [
      { title: t.callout, subtext: t.calloutLine, group: t.ours, aliases: ['callout', 'note', 'info'], icon: <StickyNote size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'callout' }) } },
      ...(of === 'doc' ? [{ title: t.page, subtext: t.pageLine, group: t.ours, aliases: ['page', 'sub'], icon: <FileText size={18} />, onItemClick: () => { const doc = makeDoc(box, { parent: id }); insertOrUpdateBlockForSlashMenu(editor, { type: 'page', props: { doc: doc.id } }); go('docs', doc.id) } }] : []),
      ...([[2, t.two], [3, t.three]] as const).map(([many, title]) => ({ title, subtext: t.columnsLine, group: t.ours, aliases: ['columns', 'column', 'side', 'cot'], icon: <Columns3 size={18} />, onItemClick: () => { const block = insertOrUpdateBlockForSlashMenu(editor, { type: 'columns', children: Array.from({ length: many }, () => ({ type: 'column' as const, children: [{ type: 'paragraph' as const }] })) }), first = editor.getBlock(block.id)?.children[0]?.children[0]; if (first) editor.setTextCursorPosition(first.id) } })),
      { title: t.part, subtext: t.partLine, group: t.ours, aliases: ['synced', 'part', 'piece', 'section', 'phan'], icon: <Files size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'part', props: { here: id } }) } },
      { title: t.card, subtext: t.cardLine, group: t.ours, aliases: ['link', 'bookmark', 'card', 'url'], icon: <Bookmark size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'card' }) } },
      { title: t.cut, subtext: t.cutLine, group: t.ours, aliases: ['page break', 'print', 'cut', 'ngat'], icon: <Scissors size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'pageBreak' }) } },
      { title: t.board, subtext: t.boardLine, group: t.ours, aliases: ['whiteboard', 'board', 'draw', 'sketch', 've'], icon: <Palette size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'board', props: { board: makeBoard(box).id } }) } },
      ...liveBoards(box.all('board')).map((one) => ({ title: one.title || t.board, subtext: t.boardOld, group: t.boards, aliases: ['whiteboard', 'board', 'draw'], icon: <Palette size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'board', props: { board: one.id } }) } })),
      ...box.all('card').filter((one) => !one.goal).map((one) => ({ title: titleOf(box, one, box.one('house', 'house')!.lang, one.as), subtext: box.one('panel', one.panel)?.name ?? '', group: t.numbers, aliases: ['number', 'chart', 'figure', 'so', 'bieu do'], icon: <ChartNoAxesCombined size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'number', props: { card: one.id } }) } })),
      ...box.all('table').map((table) => ({ title: table.name, subtext: t.liveLine, group: t.live, aliases: ['table', 'view', 'live', 'database'], icon: <Glyph icon={table.icon} size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: 'view', props: { table: table.id, view: table.views[0]!.id } }) } })),
    ]
    const usual = getDefaultReactSlashMenuItems(editor)
    const pages: DefaultReactSuggestionItem[] = of !== 'doc' || apart || editor.document.length > 1 || editor.document[0]?.type !== 'paragraph' ? [] : starters.map(template => ({
      title: template[lang][0], subtext: template[lang][1], group: lang === 'vi' ? 'Trang mẫu' : 'Ready pages',
      icon: <Glyph icon={template.icon} size={18} />, aliases: [template.id, template.en[0], template.vi[0]],
      onItemClick: () => {
        if (readOnly || canWrite?.() === false) return
        const [head, ...rest] = readyPage(box, template.id, lang)
        if (!head) return
        if (!box.one('doc', id)?.title) box.patch('doc', id, { title: readyName(box, template.id, lang), icon: template.icon })
        editor.transact(() => {
          const first = insertOrUpdateBlockForSlashMenu(editor, head as never)
          const added = editor.insertBlocks(rest as never, first.id, 'after')
          editor.setTextCursorPosition(added.find(one => one.type === 'paragraph')?.id ?? first.id, 'start')
        })
        editor.focus()
      },
    }))
    return filterSuggestionItems([...pages, ...usual, ...own], asked)
  }
  const mention = async (asked: string) => {
    const add = (kind: string, one: string) => () => { editor.insertInlineContent([{ type: 'mention', props: { of: kind, id: one } }, ' '] as never) }, day = dayStart(Date.now())
    const all: DefaultReactSuggestionItem[] = [
      ...box.all('person').filter((one) => !one.left).map((one) => ({ title: one.name, subtext: one.role, group: t.people, icon: <Who person={one} size={26} />, onItemClick: add('person', one.id) })),
      ...([[t.today, 0], [t.tomorrow, 1], [t.nextWeek, 7]] as const).map(([title, days]) => ({ title, subtext: when(day + days * 86_400_000 + 43_200_000), group: t.days, icon: <CalendarDays size={18} />, onItemClick: add('day', String(day + days * 86_400_000)) })),
      ...readableDocs(box).filter((one) => one.id !== id && one.title).map((one) => ({ title: one.title, group: t.pages, icon: <Glyph icon={one.icon} size={18} />, onItemClick: add('doc', one.id) })),
      ...box.all('row').filter((one) => !one.bin).map((one) => ({ title: rowName(box, one.id), subtext: box.one('table', one.table)?.name, group: t.rows, icon: <Table2 size={18} />, onItemClick: add('row', one.id) })),
    ]
    // There are too many of these to show before something was asked for.
    const said = fold(asked).split(/\s+/).filter(Boolean), facts: DefaultReactSuggestionItem[] = asked.trim().length < 2 ? [] : factsFor(box).flatMap((fact) => { const [whose, what] = factName(box, fact), text = fold(`${whose} ${what}`); return said.every((word) => text.includes(word)) ? [{ title: fact.was, subtext: `${whose} ${what}`.trim(), group: t.facts, icon: <Activity size={18} />, onItemClick: add('fact', factId(fact)) }] : [] }).slice(0, 6)
    const found = filterSuggestionItems(all, asked).concat(facts), seen = new Map<string, number>(), few = found.filter((one) => { const n = (seen.get(one.group!) ?? 0) + 1; seen.set(one.group!, n); return n <= (one.group === t.facts ? 6 : 5) })
    return asked.trim() && of === 'doc' && !few.some((one) => one.group !== t.facts && one.title.toLowerCase() === asked.trim().toLowerCase()) ? [...few, { title: `${t.make} "${asked.trim()}"`, group: t.pages, icon: <FileText size={18} />, onItemClick: () => { const doc = makeDoc(box, { parent: id, title: asked.trim() }); add('doc', doc.id)() } }] : few
  }
  return (<>
    {of === 'doc' ? <Carets of={of} id={id} /> : null}
    <BlockNoteView editor={editor} className="ws-editor" theme={mode} editable={!readOnly} onClick={(event) => { if (readOnly || !(event.target instanceof Node) || !editor.domElement?.contains(event.target)) return; const sel = getSelection(); if (!sel || sel.rangeCount === 0 || !editor.domElement.contains(sel.anchorNode)) editor.focus() }} onPasteCapture={() => { if (of === 'doc') nameFromPaste(editor, box, id) }} onKeyDownCapture={(event) => { if (keepAddress(editor, event.nativeEvent) || inColumn(editor, event.nativeEvent)) { event.preventDefault(); event.stopPropagation() } }} slashMenu={false} formattingToolbar={false}>
      <SuggestionMenuController triggerCharacter="/" getItems={slash} suggestionMenuComponent={Menu} />
      <SuggestionMenuController triggerCharacter="@" getItems={mention} suggestionMenuComponent={Menu} />
      <FormattingToolbarController formattingToolbar={() => <FormattingToolbar>{getFormattingToolbarItems()}{onRemark ? <RemarkButton key="remark" onRemark={onRemark} /> : null}</FormattingToolbar>} />
    </BlockNoteView>
    {of === 'doc' && !apart && !readOnly ? <Review editor={editor} canWrite={canWrite} /> : null}
    {also && !readOnly ? <Beside of={of} id={id} body={editor.document} also={also} onGo={(block) => editor.domElement?.querySelector(`[data-id="${CSS.escape(block)}"]`)?.scrollIntoView({ block: 'center' })} /> : null}
  </>)
}
