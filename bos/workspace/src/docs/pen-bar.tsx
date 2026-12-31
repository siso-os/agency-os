// origin: siso build, after the row of tools Notion and Craft keep above a phone's keyboard. The library pins its toolbar there;
// what stands in it is ours. With nothing marked it adds, ticks, moves and undoes, so nobody has to know "/" or hold a line; with
// words marked it dresses them. On a desk the toolbar is as it was.
import { useEffect, useMemo, useRef, type FC, type ReactElement } from 'react'
import { SuggestionMenu } from '@blocknote/core/extensions'
import { FormattingToolbar, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext, useEditorState, useExtension, useUIMode } from '@blocknote/react'
import { ArrowDown, ArrowUp, AtSign, Keyboard, List, MessageSquarePlus, Plus, SquareCheck, Type, Undo2 } from 'lucide-react'
import { words } from '../base/words.ts'

type Remark = (quote: string, block?: string) => void
const useT = words(
  { remark: 'Say something about this', add: 'Add something here', heading: 'Heading', list: 'List', tick: 'Things to tick', name: 'Name a person, a page or a day', up: 'Move up', down: 'Move down', undo: 'Undo', away: 'Put the keyboard away' },
  { remark: 'Góp ý về đoạn này', add: 'Thêm vào đây', heading: 'Tiêu đề', list: 'Danh sách', tick: 'Việc cần đánh dấu', name: 'Nhắc tên người, trang hoặc ngày', up: 'Chuyển lên', down: 'Chuyển xuống', undo: 'Hoàn tác', away: 'Ẩn bàn phím' },
)
/** Of the library's own tools, those for words that are marked, and those that only show on a picture, a file or a table. */
const DRESS = ['boldStyleButton', 'italicStyleButton', 'underlineStyleButton', 'strikeStyleButton', 'colorStyleButton', 'createLinkButton'], THING = ['fileCaptionButton', 'replaceFileButton', 'fileDeleteButton', 'tableCellMergeButton']
const some = (keys: string[]) => getFormattingToolbarItems().filter((one) => keys.includes(String(one.key)))

/** The toolbar of an editor. The part stays the same one while the page around it is drawn again, so an open choice in it stays open. */
export function usePenBar(onRemark?: Remark): FC {
  const say = useRef(onRemark), has = !!onRemark
  useEffect(() => { say.current = onRemark })
  return useMemo(() => function PenBar() { return <Tools onRemark={has ? (quote, block) => say.current?.(quote, block) : undefined} /> }, [has])
}
function Tools({ onRemark }: { onRemark?: Remark }) {
  const phone = useUIMode() === 'mobile', editor = useBlockNoteEditor(), marked = useEditorState({ editor, selector: ({ editor: on }) => !!on.getSelectedText() })
  // The page ends above the row while it stands there, and the line being written comes into sight.
  useEffect(() => {
    if (!phone) return
    const root = document.documentElement, at = editor.getTextCursorPosition().block.id; root.dataset.pen = ''
    const soon = requestAnimationFrame(() => editor.domElement?.querySelector(`[data-id="${CSS.escape(at)}"]`)?.scrollIntoView({ block: 'nearest' }))
    return () => { cancelAnimationFrame(soon); delete root.dataset.pen }
  }, [phone, editor])
  const remark = onRemark ? <RemarkButton key="remark" onRemark={onRemark} /> : null
  if (!phone) return <FormattingToolbar>{getFormattingToolbarItems()}{remark}</FormattingToolbar>
  return marked ? <FormattingToolbar>{some(DRESS)}{remark}<Away /></FormattingToolbar> : <FormattingToolbar>{some(THING)}<Pen /><Away /></FormattingToolbar>
}
function RemarkButton({ onRemark }: { onRemark: Remark }) {
  const Parts = useComponentsContext()!, editor = useBlockNoteEditor(), t = useT()
  return <Parts.FormattingToolbar.Button className="bn-button" mainTooltip={t.remark} label={t.remark} icon={<MessageSquarePlus size={16} />} onClick={() => onRemark(editor.getSelectedText(), editor.getTextCursorPosition().block.id)} />
}
/** What a thumb does while writing: each acts on the line the caret is in, and the keyboard stays. */
function Pen() {
  const Parts = useComponentsContext()!, editor = useBlockNoteEditor(), menu = useExtension(SuggestionMenu), t = useT()
  const at = useEditorState({ editor, selector: ({ editor: on }) => { const { block, prevBlock, nextBlock, parentBlock } = on.getTextCursorPosition(); return { type: block.type as string, written: Array.isArray(block.content), first: !prevBlock && !parentBlock, last: !nextBlock && !parentBlock } } })
  const here = () => editor.getTextCursorPosition().block
  const turn = (type: string, props?: object) => { const one = here(); editor.updateBlock(one, (one.type === type ? { type: 'paragraph' } : { type, props }) as never); editor.focus() }
  const add = () => { const one = here(); if (!Array.isArray(one.content) || one.content.length) editor.setTextCursorPosition(editor.insertBlocks([{ type: 'paragraph' }], one, 'after')[0]!); editor.focus(); menu.openSuggestionMenu('/') }
  const each = (label: string, icon: ReactElement, press: () => void, more?: { on?: boolean; off?: boolean }) => <Parts.FormattingToolbar.Button key={label} className="bn-button" label={label} mainTooltip={label} icon={icon} onClick={press} isSelected={more?.on} isDisabled={more?.off} />
  return <>
    {each(t.add, <Plus />, add)}
    {at.written ? <>
      {each(t.heading, <Type />, () => turn('heading', { level: 2 }), { on: at.type === 'heading' })}
      {each(t.list, <List />, () => turn('bulletListItem'), { on: at.type === 'bulletListItem' })}
      {each(t.tick, <SquareCheck />, () => turn('checkListItem'), { on: at.type === 'checkListItem' })}
      {each(t.name, <AtSign />, () => { editor.focus(); menu.openSuggestionMenu('@') })}
    </> : null}
    {each(t.up, <ArrowUp />, () => { editor.moveBlocksUp(); editor.focus() }, { off: at.first })}
    {each(t.down, <ArrowDown />, () => { editor.moveBlocksDown(); editor.focus() }, { off: at.last })}
    {each(t.undo, <Undo2 />, () => { editor.undo(); editor.focus() })}
  </>
}
function Away() {
  const Parts = useComponentsContext()!, editor = useBlockNoteEditor(), t = useT()
  return <Parts.FormattingToolbar.Button className="bn-button ws-pen-away" label={t.away} mainTooltip={t.away} icon={<Keyboard />} onClick={() => editor.blur()} />
}
