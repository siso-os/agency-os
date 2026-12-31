// origin: siso build. A web address pasted on an empty line: a preview, and one Escape or Undo gives the address back (as Notion has it).
import { closeHistory } from '@tiptap/pm/history'
import type { PageEditor } from './blocks.tsx'
import type { Box } from '../base/box.ts'
import { address } from './html.ts'
import { destination, visible } from './link.ts'

const converted = new WeakMap<PageEditor, PageEditor['prosemirrorState']['doc']>()

export function keepAddress(editor: PageEditor, event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.isComposing || converted.get(editor) !== editor.prosemirrorState.doc) return false
  converted.delete(editor)
  return editor.undo()
}

export function pasteAddress(editor: PageEditor, box: Box, raw?: string) {
  const url = address(raw), { block, nextBlock } = editor.getTextCursorPosition()
  if (!url || !/^https?:/i.test(url) || block.type !== 'paragraph' || block.content.length || block.children.length || !editor.prosemirrorState.selection.empty) return false
  // Make the address a real undo stop, even when the preview is instant.
  editor.transact(tr => {
    closeHistory(tr)
    editor.updateBlock(block, { content: [url] })
    editor.setTextCursorPosition(block.id, 'end')
  })
  const plain = editor.prosemirrorState.doc
  queueMicrotask(() => {
    if (!navigator.onLine || !editor.domElement?.isConnected || editor.prosemirrorState.doc !== plain) return
    try { new URL(url) } catch { return }
    const ref = destination(url, location.href)
    if (ref && !visible(box, ref)) return
    if (!ref && new URL(url, location.href).origin === location.origin) return
    editor.transact(tr => {
      closeHistory(tr)
      if (ref) {
        editor.updateBlock(block.id, { type: 'paragraph', content: [{ type: 'mention', props: { ...ref } }] })
        editor.setTextCursorPosition(block.id, 'end')
      } else {
        editor.updateBlock(block.id, { type: 'card', props: { url } })
        const next = nextBlock?.type === 'paragraph' && !nextBlock.content.length ? nextBlock : editor.insertBlocks([{ type: 'paragraph' }], block.id, 'after')[0]!
        editor.setTextCursorPosition(next.id, 'start')
      }
    })
    converted.set(editor, editor.prosemirrorState.doc)
  })
  return true
}
