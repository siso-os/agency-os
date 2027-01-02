// origin: a partner's supplier page, taken over as code and set on the box. The answers to a supplier's code, as every page gives them: yes, no, that other one,
// a new one, it is right after all. Each is said back in a few words, and Undo takes it back. A thing that has another code there is asked about first.
import { useState, type ReactNode } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { type Change } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { go, words } from '../base/words.ts'
import { MAX_BULK, applyMatchChanges, planBulkApprove, planBulkKeep, planBulkRefuse, planBulkUndo, runChunkedMatch, type BulkApproveResult, type BulkItemOutcome, type BulkRefuseResult, type BulkUndoResult } from './bulk.ts'
import { makeNew, severalOf } from './make.ts'
import type { Chip } from './match/score.ts'
import { refuse, take, type Take } from './pairs.ts'
import { useMakeT } from './making.tsx'
import { fill, useT } from './say.ts'
import { TakeAsks, useAsking } from './take-asks.tsx'
import type { Their, Work } from './work.ts'

export interface LastBatch { id: string; count: number }

export interface Answers {
  /** To one of ours; without one, to what was found. */ yes: (all: readonly Their[], row?: string, confirmName?: boolean) => void
  no: (one: Their, row: string, why?: readonly Chip[]) => void
  noMany: (all: readonly Their[], why: readonly Chip[], note: string) => void
  undoBatch: (batch: string) => void
  lastBatch: LastBatch | null
  clearBatch: () => void
  /** They are right after all. */ right: (all: readonly Their[]) => void
  /** They are not: every one is taken off, and not offered again. */ part: (all: readonly Their[]) => void
  create: (all: readonly Their[]) => void
  /** They are made: it is said, and what was matched on the way. */ did: (made: readonly string[], matched: number) => void
  /** Stands on the page once: the question where a thing has another code already, and what a line that lists several colours is. */ asks: ReactNode
  /** In a drawer: the lines that list several colours are asked about now, in the place of the question. */ asking: boolean
}
const useBatchT = words({
  refusedN: 'Refused {n} matches', undoneN: 'Undid {n} matches', partedN: '{n} matches parted', undo: 'Undo', back: 'Put back', twins: '{n} left alone: the supplier has two codes on one product. Part one of them first.', none: 'Nothing was changed. Somebody was here before you.', partial: 'Some parts could not be saved. Try again for the rest.',
}, {
  refusedN: 'Đã từ chối {n} gợi ý khớp', undoneN: 'Đã hoàn tác {n} mã', partedN: 'Đã gỡ khớp {n} mã', undo: 'Hoàn tác', back: 'Đã trả lại như cũ', twins: 'Để nguyên {n}: nhà cung cấp có hai mã cho một sản phẩm. Gỡ một mã trước.', none: 'Chưa có gì thay đổi. Có người vừa xử lý mã này.', partial: 'Một phần chưa lưu được. Hãy thử lại cho các mã còn lại.',
})
export function useAnswers(work: Work, onDone?: () => void, inside = false): Answers {
  const box = useBox(), t = useT(), bt = useBatchT(), m = useMakeT(), { toast } = useToast()
  const { held, setHeld, making, setMaking } = useAsking()
  const [lastBatch, setLastBatch] = useState<LastBatch | null>(null)
  /** Asked of the server where there is one, worked out here where there is none. */
  const send = async <R,>(body: { action: string; items?: object[]; batch?: string; note?: string; why?: readonly Chip[]; confirmName?: boolean }, plan: () => { changes: Change[]; result: R }): Promise<R | undefined> => {
    if (box.source.supplierMatches) { const res = await box.source.supplierMatches(body); return res.ok ? await res.json() as R : undefined }
    const { changes, result } = plan(); applyMatchChanges(box, changes); return result
  }
  const sendMany = <T extends object, R extends { batch: string; items: BulkItemOutcome[] }>(
    items: readonly T[],
    key: 'approved' | 'refused' | 'kept',
    bodyOf: (chunk: readonly T[], batch: string) => { action: string; items: object[]; batch: string; note?: string; why?: readonly Chip[]; confirmName?: boolean },
    planOf: (chunk: readonly T[], batch: string) => { changes: Change[]; result: R },
  ) => runChunkedMatch(items, key, (chunk, batch) => send(bodyOf(chunk, batch), () => planOf(chunk, batch)))
  /** Said with its way back on it. */
  const said = (title: string, batch: string, description?: string) => { toast({ type: 'success', title, ...(description ? { description } : {}), action: { label: bt.undo, onClick: () => void send({ action: 'undo', batch }, () => planBulkUndo(box, box.me, { batch })).then((res) => { toast(res?.undone ? { type: 'success', title: bt.back } : { type: 'error', title: bt.none }) }) } }); onDone?.() }
  const heldItems = (all: readonly Their[]) => all.flatMap((each) => (each.held ? [{ seller: each.seller, code: each.code, row: each.held.row }] : []))
  const good = (title: string, description?: string) => { toast({ type: 'success', title, ...(description ? { description } : {}) }); onDone?.() }
  const one = (each: Take) => fill(t.matchedTo, { code: each.code, name: rowName(box, each.row) })
  const told = (made: readonly string[]) => {
    if (made.length === 1) {
      toast({ type: 'success', title: fill(t.madeOne, { name: rowName(box, made[0]!) }), action: { label: t.openEdit, onClick: () => go('goods', made[0]!) } })
      onDone?.()
      return
    }
    toast({ type: 'success', title: fill(t.madeN, { n: made.length }), action: { label: t.undoIt, onClick: () => { box.undo() } } })
    onDone?.()
  }

  const finishApprove = (takes: readonly Take[], res: BulkApproveResult, failedChunks = 0) => {
    const conflicts = res.items.filter((item) => !item.ok && item.why === 'conflict')
    if (takes.length === 1 && conflicts[0]?.by) return setHeld({ take: takes[0]!, by: conflicts[0].by })
    if (res.approved > 0) {
      if (res.approved > 1) setLastBatch({ id: res.batch, count: res.approved })
      const first = res.items.find((item) => item.ok)
      const firstTake = first ? takes.find((each) => each.seller === first.seller && each.code === first.code) : undefined
      const notes = [conflicts.length ? fill(t.skipped, { n: conflicts.length }) : '', failedChunks ? bt.partial : ''].filter(Boolean)
      good(
        res.approved === 1 && firstTake ? one(firstTake) : fill(t.matchedN, { n: res.approved }),
        notes.length ? notes.join(' ') : undefined,
      )
    } else if (failedChunks) {
      toast({ type: 'error', title: bt.partial })
    }
  }

  return {
    lastBatch,
    clearBatch: () => setLastBatch(null),
    yes(all, row, confirmName = false) {
      const takes = all.flatMap(({ seller, code, found }): Take[] => (row ? [{ seller, code, row, ...(found?.row === row ? { how: found.how, score: found.score } : { how: 'hand' as const }) }] : found ? [{ seller, code, row: found.row, how: found.how, score: found.score }] : []))
      if (!takes.length) return
      const mustConfirm = confirmName || takes.length === 1
      void sendMany(
        takes,
        'approved',
        (chunk, batch) => ({ action: 'approve', items: [...chunk], confirmName: mustConfirm, batch }),
        (chunk, batch) => planBulkApprove(box, box.me, { items: chunk, confirmName: mustConfirm, batch }),
      ).then(({ result, failedChunks }) => {
        if (result) finishApprove(takes, result, failedChunks)
        else if (failedChunks) toast({ type: 'error', title: bt.partial })
      })
    },
    part(all) {
      const items = heldItems(all), note = t.undo; if (!items.length) return
      void sendMany(
        items,
        'refused',
        (chunk, batch) => ({ action: 'refuse', items: [...chunk], note, batch }),
        (chunk, batch) => planBulkRefuse(box, box.me, { items: chunk, note, batch }),
      ).then(({ result: res, failedChunks }) => {
        if (!res?.refused) return void toast({ type: 'error', title: failedChunks ? bt.partial : bt.none })
        if (res.refused > 1) setLastBatch({ id: res.batch, count: res.refused })
        const one = res.refused === 1 ? all.find((each) => each.held && res.items.some((item) => item.ok && item.code === each.code)) : undefined
        said(one ? fill(t.undone, { code: one.code, name: rowName(box, one.held!.row) || '—' }) : fill(bt.partedN, { n: res.refused }), res.batch, failedChunks ? bt.partial : undefined)
      })
    },
    no(their, row, why) { if (their.held && !why?.length) return this.part([their]); refuse(box, their, row, why); good(fill(their.held ? t.undone : t.refused, { code: their.code, name: rowName(box, row) || '—' })) },
    noMany(all, why, note) {
      const items = all.flatMap((each) => {
        const row = each.held && !each.gone ? each.held.row : each.found?.row
        return row ? [{ seller: each.seller, code: each.code, row }] : []
      })
      if (!items.length) return
      void sendMany(
        items,
        'refused',
        (chunk, batch) => ({ action: 'refuse', items: [...chunk], why, note, batch }),
        (chunk, batch) => planBulkRefuse(box, box.me, { items: chunk, why, note, batch }),
      ).then(({ result, failedChunks }) => {
        if (result && result.refused > 0) good(fill(bt.refusedN, { n: result.refused }), failedChunks ? bt.partial : undefined)
        else if (failedChunks) toast({ type: 'error', title: bt.partial })
      })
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
    right(all) {
      const items = heldItems(all.filter((each) => !each.gone)); if (!items.length) return
      void sendMany(
        items,
        'kept',
        (chunk, batch) => ({ action: 'keep', items: [...chunk], batch }),
        (chunk, batch) => planBulkKeep(box, box.me, { items: chunk, batch }),
      ).then(({ result: res, failedChunks }) => {
        const twins = res?.items.filter((item) => item.why === 'duplicate_target').length ?? 0
        const more = [twins ? fill(bt.twins, { n: twins }) : '', failedChunks ? bt.partial : ''].filter(Boolean).join(' ') || undefined
        if (!res?.kept) return void toast({ type: 'error', title: more ?? bt.none })
        if (res.kept > 1) setLastBatch({ id: res.batch, count: res.kept })
        said(res.kept === 1 ? fill(t.keptOne, { code: res.items.find((item) => item.ok)!.code }) : fill(t.keptN, { n: res.kept }), res.batch, more)
      })
    },
    create(all) { if (all.some(severalOf)) return setMaking(all); const made = makeNew(box, all, work.theirs, { colour: m.axis, family: m.family }); if (!made.length) return void toast({ type: 'error', title: t.madeNone }); told(made) },
    did(made, matched) { if (made.length) told(made); else good(fill(t.matchedN, { n: matched })) },
    asking: inside && !!making,
    asks: <TakeAsks inside={inside} held={held} onHeld={setHeld} onReplace={(each) => { take(box, [each], true); good(one(each)) }} making={making} work={work} onMaking={setMaking} onMade={(made, matched) => { if (made.length) told(made); else good(fill(t.matchedN, { n: matched })) }} />,
  }
}
