// origin: a partner's supplier page, taken over as code and set on the box. The answers to a supplier's code, as every page gives them: yes, no, that other one,
// a new one, it is right after all. Each is said back in a few words, and Undo takes it back. A thing that has another code there is asked about first.
import { useState, type ReactNode } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { words } from '../base/words.ts'
import { applyMatchChanges, planBulkApprove, planBulkRefuse, planBulkUndo, type BulkApproveResult, type BulkRefuseResult, type BulkUndoResult } from './bulk.ts'
import { makeNew } from './make.ts'
import type { Chip } from './match/score.ts'
import { keep, refuse, take, type Take } from './pairs.ts'
import { useMakeT } from './making.tsx'
import { fill, useT } from './say.ts'
import type { Their, Work } from './work.ts'

export interface LastBatch { id: string; count: number }

export interface Answers {
  /** To one of ours; without one, to what was found. */ yes: (all: readonly Their[], row?: string, confirmName?: boolean) => void
  no: (one: Their, row: string, why?: readonly Chip[]) => void
  noMany: (all: readonly Their[], why: readonly Chip[], note: string) => void
  undoBatch: (batch: string) => void
  lastBatch: LastBatch | null
  clearBatch: () => void
  right: (all: readonly Their[]) => void
  create: (all: readonly Their[]) => void
  /** They are made: it is said, and what was matched on the way. */ did: (made: readonly string[], matched: number) => void
  /** Stands on the page once: the question where a thing has another code already. */ asks: ReactNode
}
const useBatchT = words({
  refusedN: 'Refused {n} matches', undoneN: 'Undid {n} matches',
}, {
  refusedN: 'Đã từ chối {n} gợi ý khớp', undoneN: 'Đã hoàn tác {n} mã',
})
export function useAnswers(work: Work, onDone?: () => void): Answers {
  const box = useBox(), t = useT(), bt = useBatchT(), m = useMakeT(), { toast } = useToast()
  const [held, setHeld] = useState<{ take: Take; by: string } | null>(null)
  const [lastBatch, setLastBatch] = useState<LastBatch | null>(null)
  const good = (title: string, description?: string) => { toast({ type: 'success', title, ...(description ? { description } : {}) }); onDone?.() }
  const one = (each: Take) => fill(t.matchedTo, { code: each.code, name: rowName(box, each.row) })
  const told = (made: readonly string[]) => good(made.length === 1 ? fill(t.madeOne, { name: rowName(box, made[0]!) }) : fill(t.madeN, { n: made.length }))

  const finishApprove = (takes: readonly Take[], res: BulkApproveResult) => {
    const conflicts = res.items.filter((item) => !item.ok && item.why === 'conflict')
    if (takes.length === 1 && conflicts[0]?.by) return setHeld({ take: takes[0]!, by: conflicts[0].by })
    if (res.approved > 0) {
      if (res.approved > 1) setLastBatch({ id: res.batch, count: res.approved })
      const first = res.items.find((item) => item.ok)
      const firstTake = first ? takes.find((each) => each.seller === first.seller && each.code === first.code) : undefined
      good(
        res.approved === 1 && firstTake ? one(firstTake) : fill(t.matchedN, { n: res.approved }),
        conflicts.length ? fill(t.skipped, { n: conflicts.length }) : undefined,
      )
    }
  }

  return {
    lastBatch,
    clearBatch: () => setLastBatch(null),
    yes(all, row, confirmName = false) {
      const takes = all.flatMap(({ seller, code, found }): Take[] => (row ? [{ seller, code, row, ...(found?.row === row ? { how: found.how, score: found.score } : { how: 'hand' as const }) }] : found ? [{ seller, code, row: found.row, how: found.how, score: found.score }] : []))
      if (!takes.length) return
      const payload = { action: 'approve', items: takes, confirmName: confirmName || takes.length === 1 }
      if (box.source.supplierMatches) {
        void box.source.supplierMatches(payload).then(async (res) => { if (res.ok) finishApprove(takes, await res.json() as BulkApproveResult) })
        return
      }
      const { changes, result } = planBulkApprove(box, box.me, { items: takes, confirmName: payload.confirmName })
      applyMatchChanges(box, changes)
      finishApprove(takes, result)
    },
    no(their, row, why) { refuse(box, their, row, why); good(fill(their.held ? t.undone : t.refused, { code: their.code, name: rowName(box, row) || '—' })) },
    noMany(all, why, note) {
      const items = all.flatMap((each) => {
        const row = each.held && !each.gone ? each.held.row : each.found?.row
        return row ? [{ seller: each.seller, code: each.code, row }] : []
      })
      if (!items.length) return
      const done = (res: BulkRefuseResult) => { if (res.refused > 0) good(fill(bt.refusedN, { n: res.refused })) }
      if (box.source.supplierMatches) {
        void box.source.supplierMatches({ action: 'refuse', items, why, note }).then(async (res) => { if (res.ok) done(await res.json() as BulkRefuseResult) })
        return
      }
      const { changes, result } = planBulkRefuse(box, box.me, { items, why, note })
      applyMatchChanges(box, changes)
      done(result)
    },
    undoBatch(batch) {
      const done = (res: BulkUndoResult) => {
        setLastBatch(null)
        if (res.undone > 0) good(fill(bt.undoneN, { n: res.undone }))
      }
      if (box.source.supplierMatches) {
        void box.source.supplierMatches({ action: 'undo', batch }).then(async (res) => { if (res.ok) done(await res.json() as BulkUndoResult) })
        return
      }
      const { changes, result } = planBulkUndo(box, box.me, { batch })
      applyMatchChanges(box, changes)
      done(result)
    },
    right(all) { const some = all.filter((each) => each.held && !each.gone); box.together(() => { for (const each of some) keep(box, each, each.held!.row) }); if (some.length) good(some.length === 1 ? fill(t.keptOne, { code: some[0]!.code }) : fill(t.keptN, { n: some.length })) },
    create(all) { const made = makeNew(box, all, work.theirs, { colour: m.axis, family: m.family }); if (!made.length) return void toast({ type: 'error', title: t.madeNone }); told(made) },
    did(made, matched) { if (made.length) told(made); else good(fill(t.matchedN, { n: matched })) },
    asks: <ConfirmDialog open={!!held} onOpenChange={(to) => { if (!to) setHeld(null) }} title={held ? fill(t.isHeld, { name: rowName(box, held.take.row), code: held.by }) : ''} description={held ? fill(t.heldWhy, { code: held.by }) : ''} cancelLabel={t.cancel} confirmLabel={t.replace} onConfirm={() => { if (!held) return; take(box, [held.take], true); const { take: each } = held; setHeld(null); good(one(each)) }} />,
  }
}
