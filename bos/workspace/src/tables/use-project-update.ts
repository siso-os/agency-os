// origin: siso build. Track this post through the shared outbox, independently of unrelated writes.
import { useRef, useState, useSyncExternalStore } from 'react'
import { useAfter, useNextFrame } from '@siso-blocks/bos'
import { useBox } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type ProjectHealth, type Row } from '../base/model.ts'
import { limitsOf, seesCell } from '../roles/api.ts'
import { labels } from './weekly.ts'
import type { Fact } from './weekly-facts.ts'
import type { Update } from './project-index.ts'

export interface Draft { health?: ProjectHealth; facts: Fact[]; since: number }
export function useProjectPost(row: Row, draft?: Draft) {
  const box = useBox(), trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(!!draft), [health, choose] = useState<ProjectHealth | undefined>(draft?.health), [text, type] = useState('')
  const [kept, keep] = useState(() => draft?.facts ?? [])
  // A role can change while an otherwise valid draft stays open.
  const facts = !draft ? [] : kept.filter(f => f.key !== 'budget' || ['spent', 'budget'].every(key =>
    typeof row.values[key] === 'number' && seesCell(box, limitsOf(box, box.one('person', box.me)), row.table, key, row)))
  const remove = (key: string) => keep(list => list.filter(f => f.key !== key))
  const [pending, wait] = useState<Update>(), [failed, refuse] = useState<Update>(), [undo, offer] = useState<{ entry: Update; until: number }>()
  const waiting = useSyncExternalStore(box.subscribe, () => !!pending && box.waitsWith('remark', pending.id))
  const nextFrame = useNextFrame()
  const close = () => { setOpen(false); nextFrame(() => trigger.current?.focus()) }
  const post = () => {
    if (pending || !health || (!text.trim() && !facts.length)) return
    const words = text.trim() || labels[box.one('house', 'house')?.lang ?? 'en'][health]
    const spent = facts.find(f => f.key === 'budget')?.line
    const projectFacts = facts.length ? { only: !text.trim(), lines: facts.filter(f => f.key !== 'budget').map(f => f.line), ...(spent ? { spent } : {}) } : undefined
    const entry: Update = { id: failed?.id ?? newId(), at: failed?.at ?? Date.now(), on: { of: 'row', id: row.id }, by: box.me, health, words, ...(projectFacts ? { projectFacts } : {}) }
    wait(entry); refuse(undefined); close()
    box.put('remark', entry)
  }
  useAfter(!waiting && pending, 0, () => {
    if (!pending) return
    wait(undefined)
    if (!box.one('remark', pending.id)) { refuse(pending); setOpen(true); return }
    choose(undefined); keep([]); type(''); offer({ entry: pending, until: Date.now() + 8000 })
  })
  useAfter(undo, 8000, () => offer(undefined))
  const unchanged = () => undo && Date.now() < undo.until && same(undo.entry, box.one('remark', undo.entry.id))
  const takeBack = undo && unchanged() ? () => {
    if (unchanged()) box.drop('remark', undo.entry.id)
    offer(undefined)
  } : undefined
  return { facts, remove, trigger, open, setOpen, health, choose, text, type, pending, failed, close, post, takeBack }
}
