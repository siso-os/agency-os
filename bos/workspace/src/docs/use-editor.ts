// origin: siso build. The editor and what is kept of it, tied together while a page is open (keeping.ts); and which heading is in view.
import { useEffect, useRef } from 'react'
import { useBox, type Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { useLive } from '../live/live.ts'
import type { PageEditor } from './blocks.tsx'
import { keeping, type KeepingOptions, type Paper } from './keeping.ts'
import { textOf, type Block } from './write.ts'

/** Where the cursor stands: in which block, and how many letters in. */
function caretOf(editor: PageEditor) {
  const { $from, $to } = editor.prosemirrorState.selection
  for (let deep = $from.depth; deep > 0; deep--) { const id = $from.node(deep).attrs.id as string | undefined; if (id) return { id, words: $from.parent.textContent, from: $from.parentOffset, long: $from.sameParent($to) ? $to.pos - $from.pos : 0 } }
  return null
}
/** Back there after the words around it changed: as far from the start if what is before it is the same, else as far from the end. */
function stand(editor: PageEditor, was: NonNullable<ReturnType<typeof caretOf>>) {
  let start = -1, words = ''
  editor.prosemirrorState.doc.descendants((node, pos) => { if (start >= 0) return false; if (node.attrs.id !== was.id) return true; node.descendants((sub, at) => { if (start < 0 && sub.isTextblock) { start = pos + 1 + at + 1; words = sub.textContent } return start < 0 }); return false })
  if (start < 0) return
  const kept = words.startsWith(was.words.slice(0, was.from)) ? was.from : Math.max(0, words.length - (was.words.length - was.from)), from = start + Math.min(kept, words.length)
  editor._tiptapEditor.commands.setTextSelection({ from, to: Math.min(from + was.long, start + words.length) })
}
function lay(editor: PageEditor, show: Block[]) {
  const was = editor.isFocused() ? caretOf(editor) : null
  editor.transact((step) => {
    // It is not this person's to undo.
    step.setMeta('addToHistory', false)
    const here = new Map((editor.document as unknown as Block[]).map((one) => [one.id, one])), want = new Set(show.map((one) => one.id)), gone = [...here.keys()].filter((id) => !want.has(id)), order = [...here.keys()].filter((id) => want.has(id))
    show.forEach((one, n) => {
      const full = { ...one, children: one.children ?? [] } as never
      if (order[n] === one.id) { if (!same(here.get(one.id), one)) editor.updateBlock(one.id, full); return }
      if (order.includes(one.id)) { editor.removeBlocks([one.id]); order.splice(order.indexOf(one.id), 1) }
      const before = show[n - 1]?.id, next = order[n] ?? gone[0]
      if (before) editor.insertBlocks([full], before, 'after'); else if (next) editor.insertBlocks([full], next, 'before')
      order.splice(n, 0, one.id)
    })
    if (gone.length && show.length) editor.removeBlocks(gone); else if (gone.length) editor.replaceBlocks(gone, [{ type: 'paragraph' }])
  })
  if (was) stand(editor, was)
}
export function useKeep(editor: PageEditor, of: 'doc' | 'row', id: string, off: boolean, options?: KeepingOptions) {
  const box = useBox(), opts = useRef(options)
  opts.current = options
  useEffect(() => {
    const paper: Paper = { get document() { return editor.document }, lay: (blocks) => lay(editor, blocks), composing: () => !!editor.prosemirrorView?.composing, onChange: (hear) => editor.onChange(hear) }
    return keeping(paper, box, of, id, off, {
      canWrite: () => opts.current?.canWrite ? opts.current.canWrite() : !off,
      refusedMessage: opts.current?.refusedMessage,
      onState: (status) => opts.current?.onState?.(status),
      onRetry: (retry) => opts.current?.onRetry?.(retry),
    })
  }, [editor, box, of, id, off])
}
/** Says to the others where in the page you stand, and that you write while you do. */
export function useCaretSaid(editor: PageEditor, of: 'doc' | 'row', off: boolean) {
  const live = useLive()
  useEffect(() => {
    if (of !== 'doc') return
    let writes = 0, stop: ReturnType<typeof setTimeout> | undefined
    const say = () => { const at = editor.isFocused() ? caretOf(editor) : null; live.say({ on: at ? `${at.id}/${at.from}` : undefined, does: at && Date.now() - writes < 1_800 ? 'writes' : undefined }) }
    const wrote = () => { if (off || !editor.isFocused()) return; writes = Date.now(); clearTimeout(stop); stop = setTimeout(say, 1_900); say() }
    const offs = [editor.onSelectionChange(say), editor.onChange(wrote)]
    return () => { clearTimeout(stop); for (const one of offs) if (typeof one === 'function') one(); live.say({ on: undefined, does: undefined }) }
  }, [editor, live, of, off])
}
/** Something with a name on top, put into an empty page without one: that is the page's name. */
export function nameFromPaste(editor: PageEditor, box: Box, id: string) {
  const doc = box.one('doc', id)
  if (!doc || doc.title || textOf(editor.document).trim()) return
  setTimeout(() => { const [head] = editor.document, name = head?.type === 'heading' && head.props.level === 1 && editor.document.length > 1 ? textOf([{ ...head, children: [] }]).trim() : ''; if (!head || !name || box.one('doc', id)?.title) return; box.patch('doc', id, { title: name.slice(0, 200) }); editor.removeBlocks([head.id]) }, 30)
}
/** Hands the editor to the page around it. */
export function useReady(editor: PageEditor, say?: (editor: PageEditor) => void) { useEffect(() => { say?.(editor) }, [editor, say]) }
/** The heading in view as a page scrolls under it. */
export function useInView(root: { current: HTMLElement | null }, ids: string[], say: (id: string) => void) {
  const key = ids.join()
  useEffect(() => {
    const box = root.current
    if (!box || !key) return
    const read = () => { const top = box.getBoundingClientRect().top + 140; let now = ''; for (const id of key.split(',')) { const at = box.querySelector(`[data-id="${CSS.escape(id)}"]`); if (at && at.getBoundingClientRect().top <= top) now = id } say(now || key.split(',')[0]!) }
    read(); box.addEventListener('scroll', read, { passive: true })
    return () => box.removeEventListener('scroll', read)
  }, [root, key, say])
}
