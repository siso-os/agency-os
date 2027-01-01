// origin: siso build. A change to a page while it is being written: kept as somebody's own draft, a moment after the last key.
import { useEffect, useRef, useState } from 'react'
import { useAll, useBox, useMe } from '../base/box.ts'
import { newId, type Amend, type Doc } from '../base/model.ts'
import { go } from '../base/words.ts'
import type { PageEditor } from '../docs/blocks.tsx'
import { limitsOf, stopped } from '../roles/rights.ts'

export function useWaysRedirect(what: string | undefined) {
  useEffect(() => {
    if (what) return
    const id = setTimeout(() => go('docs', 'handbook'), 0)
    return () => clearTimeout(id)
  }, [what])
}
/** May they make pages at all? A guide is one. */
export function useMayAdd() { const box = useBox(), me = useMe(); useAll('role'); return me.access !== 'guest' && !stopped(box, me, limitsOf(box, me), 'doc', null, { id: '', parent: null, order: 0, title: '', body: [], by: me.id, at: 0, made: 0 }, () => true) && (me.access === 'owner' || box.all('person').some((one) => one.boss === me.id)) }
export function useDraft(doc: Doc | undefined) {
  const box = useBox(), all = useAll('amend'), had = all.find((one) => one.doc === doc?.id && one.by === box.me && one.state === 'draft'), [first] = useState<Amend | undefined>(() => (doc ? had ?? { id: newId(), doc: doc.id, title: doc.title, body: doc.body, by: box.me, at: 0, from: doc.at, state: 'draft' } : undefined)), [one, setOne] = useState(first), [editor, setEditor] = useState<PageEditor | null>(null), wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), now = useRef(first)
  const keep = () => { clearTimeout(wait.current); wait.current = undefined; if (now.current) box.put('amend', { ...now.current, at: Date.now() }) }
  const set = (part: Partial<Amend>) => { if (!now.current) return; now.current = { ...now.current, ...part }; setOne(now.current); clearTimeout(wait.current); wait.current = setTimeout(keep, 700) }
  const act = useRef({ set, keep }); useEffect(() => { act.current = { set, keep } })
  useEffect(() => { if (!editor) return; const off = editor.onChange(() => act.current.set({ body: structuredClone(editor.document) as unknown[] })); return () => { off?.() } }, [editor])
  useEffect(() => () => { if (wait.current) act.current.keep() }, [])
  /** What is written now, and nothing more goes into the draft. */
  const take = () => { clearTimeout(wait.current); wait.current = undefined; return now.current }
  return { one, first, set, take, onReady: setEditor }
}
