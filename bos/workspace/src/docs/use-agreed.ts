// origin: siso build. The tasks a page asks for while it is written, which of them are chosen, and making them.
import { useEffect, useRef, useState } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { agreedIn, canAssign, createTasks } from './agreed.ts'
import type { PageEditor } from './blocks.tsx'
import type { Block } from './write.ts'

export function useAgreed(editor: PageEditor, canWrite?: () => boolean) {
  const box = useBox(), busy = useRef(false), read = () => agreedIn(box, editor.document as Block[])
  useAll('role'); useAll('table')
  const [items, show] = useState(read), [seen, look] = useState(''), [chosen, choose] = useState<Set<string> | null>(null), [changed, warn] = useState(false)
  useEffect(() => {
    let timer: number
    const off = editor.onChange(() => { clearTimeout(timer); timer = window.setTimeout(() => show(read()), 250) })
    return () => { clearTimeout(timer); off() }
  }, [editor])
  const create = () => {
    if (!chosen?.size || busy.current) return
    if (canWrite?.() === false || JSON.stringify(read()) !== seen) { warn(true); return }
    busy.current = true
    try {
      const made = createTasks(box, items.filter((item) => chosen.has(item.block)))
      if (!made.length) { warn(true); return }
      editor.transact(() => {
        for (const { block, row } of made) {
          const line = editor.getBlock(block)
          // From here on the task says what it is called and whether it is done. A second box to tick beside it would tell its own story.
          if (line && Array.isArray(line.content)) editor.updateBlock(block, { type: 'bulletListItem', content: [...line.content.filter((bit) => bit.type === 'mention' && (bit.props as { of: string }).of === 'person').flatMap((bit) => [bit, ' ']), { type: 'mention', props: { of: 'row', id: row } }] } as never)
        }
      })
      choose(null); show(read())
    } finally { busy.current = false }
  }
  return {
    items: canAssign(box) ? items : [], chosen, changed, create,
    open: () => { warn(false); look(JSON.stringify(items)); choose(new Set(items.map((item) => item.block))) },
    close: () => choose(null),
    turn: (block: string, on: boolean) => { const next = new Set(chosen); if (on) next.add(block); else next.delete(block); choose(next) },
  }
}
