// origin: siso build. Writing in columns: Enter goes on in the column it is in, and Backspace in an empty one takes that column away.
import type { PageEditor } from './blocks.tsx'

const empty = (block: { type: string; content?: unknown }) => block.type === 'paragraph' && Array.isArray(block.content) && !block.content.length
/** True when the key was for this and is dealt with. */
export function inColumn(editor: PageEditor, event: KeyboardEvent): boolean {
  if (event.isComposing || !editor.isEditable || event.shiftKey || (event.key !== 'Enter' && event.key !== 'Backspace') || !(event.target as HTMLElement).closest?.('.bn-editor')) return false
  const { block, nextBlock, parentBlock: column } = editor.getTextCursorPosition(), { empty: caret, $from } = editor.prosemirrorState.selection
  if (column?.type !== 'column' || !caret) return false
  if (event.key === 'Enter') { if (!empty(block) || nextBlock) return false; const [next] = editor.insertBlocks([{ type: 'paragraph' }], block, 'after'); if (next) editor.setTextCursorPosition(next.id); return true }
  if ($from.parentOffset || column.children[0]?.id !== block.id) return false
  const around = editor.getParentBlock(column.id)
  if (!around || !empty(block) || column.children.length > 1) return true
  const left = around.children.filter((one) => one.id !== column.id), n = around.children.findIndex((one) => one.id === column.id)
  if (left.length > 1) { editor.removeBlocks([column.id]); const to = left[Math.max(0, n - 1)]!.children.at(-1); if (to) editor.setTextCursorPosition(to.id, 'end'); return true }
  // One column is no column: what is in it stands in the page again.
  const { insertedBlocks: [first] } = editor.replaceBlocks([around.id], left[0]?.children.length ? left[0].children : [{ type: 'paragraph' }]); if (first) editor.setTextCursorPosition(first.id, 'end')
  return true
}
