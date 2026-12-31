// origin: siso build. Server-only rules for Making (`make`): who sees, strict state machine, concurrent double-finish guard, cost stamping for cost-restricted finishers, and erasure.
import type { World } from '../base/line.ts'
import type { Batch, Kind, Kinds } from '../base/model.ts'
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { slim } from '../base/merge.ts'
import { limitsOf, noMakeCost } from '../roles/rights.ts'
import { round3, worth } from '../stock/lots.ts'
import { homeOf, lotsOf, stockOf } from '../stock/stock.ts'
import { labourCents, leafCostOf } from './cost.ts'
import type { Make, MakePartRun, MakeState, making } from './kinds.ts'

const NEXT: Record<MakeState, readonly MakeState[]> = {
  wait: ['on', 'off'],
  on: ['done', 'off'],
  done: ['off'],
  off: [],
}

export const sees: SeesFor<typeof making> = {
  make: (me, one, { here, inside, ofRow }) => inside(me) && ofRow(here, me, one.row),
}

export const writes: WritesFor<typeof making> = {
  make: ({ me, was, now, here, isOwner }) => {
    if (!now) return was!.state === 'wait' || isOwner(me) || 'fixed'
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (now.state !== 'wait') return 'fixed'
      if (!Number.isFinite(now.n) || now.n <= 0) return 'unfilled'
      const row = here.one('row', now.row)
      return row && !row.bin ? true : 'gone'
    }
    if (was.row !== now.row || was.number !== now.number || was.by !== now.by) return 'fixed'
    if (was.state === now.state) {
      if (was.state === 'done' || was.state === 'off') return 'stepped'
      return true
    }
    return NEXT[was.state].includes(now.state) ? true : 'stepped'
  },
}

export const forget: ForgetFor<typeof making> = {
  make: 'open',
}

interface PendingStep {
  of: Kind
  item: string
  was: Partial<Kinds[Kind]> | null
  now: Partial<Kinds[Kind]> | null
  had: Kinds[Kind] | null
  whole: Kinds[Kind] | null
}

/**
 * When a cost-restricted worker finishes a production run (`on -> done` with `cost === undefined` and no `unknown`),
 * compute the true consumed parts cost + labour on the server's full (unstripped) world and stamp both the run and its finished batch.
 * Broadcasts continue to strip costs per recipient via `asSeen`, so the worker never sees costs while owners see the true cost immediately.
 */
export function stampMakeCost(here: World, who: string, step: PendingStep[]): void {
  const limits = limitsOf(here, here.one('person', who))
  for (const one of step) {
    if (one.of !== 'make') continue
    const was = one.had as Make | null
    const now = one.whole as Make | null
    if (!was || !now || was.state !== 'on' || now.state !== 'done') continue
    const blindFinisher = noMakeCost(here, limits, now)
    if (now.cost !== undefined || (now.unknown?.length && !blindFinisher)) continue

    let partsCost = 0
    let allKnown = true
    const unknown: string[] = []
    const stampedParts: MakePartRun[] = []

    for (const part of now.parts) {
      const used = part.used ?? part.n
      const partId = homeOf(here, part.row)
      const partRow = here.one('row', partId)
      const partTable = partRow && here.one('table', partRow.table)
      let partCents: number | undefined
      let partKnown = true

      if (used > 0 && partRow && partTable && stockOf(partTable)) {
        const shelf = lotsOf(here, partTable, partRow)
        if (shelf) {
          const went = shelf.went.filter((w) => w.order === now.id && w.n < 0 && !w.undoes)
          const goneQty = round3(went.reduce((sum, w) => sum + Math.abs(w.n), 0))
          const batchesKnown = went.every((w) => {
            const lot = shelf.lots.find((l) => l.batch.id === w.batch.id)
            return lot?.cents !== undefined || w.batch.cents !== undefined || w.batch.total !== undefined
          })
          if (went.length > 0 && batchesKnown) {
            let cents = went.reduce((sum, w) => sum + Math.abs(w.cents), 0)
            const deficit = round3(used - goneQty)
            if (deficit > 1e-9) {
              const unit = leafCostOf(here, partRow)
              if (unit !== undefined) cents += worth(deficit, unit)
              else partKnown = false
            }
            if (partKnown) partCents = cents
          } else if (went.length === 0) {
            const unit = leafCostOf(here, partRow)
            if (unit !== undefined) partCents = worth(used, unit)
            else partKnown = false
          } else {
            partKnown = false
          }
        } else {
          const unit = leafCostOf(here, partRow)
          if (unit !== undefined) partCents = worth(used, unit)
          else partKnown = false
        }
      } else if (used > 0 && partRow) {
        const unit = leafCostOf(here, partRow)
        if (unit !== undefined) partCents = worth(used, unit)
        else partKnown = false
      } else if (used > 0) {
        partKnown = false
      } else {
        partCents = 0
      }

      if (!partKnown) {
        allKnown = false
        if (!unknown.includes(partId)) unknown.push(partId)
      } else if (partCents !== undefined) {
        partsCost += partCents
      }

      stampedParts.push({
        ...part,
        ...(partKnown && partCents !== undefined ? { cents: partCents } : {}),
      })
    }

    const labour = labourCents(here, now.minutes)
    const totalCost = allKnown ? partsCost + labour : undefined
    const { unknown: _prevUnknown, ...restNow } = now
    const nextMake: Make = {
      ...restNow,
      parts: stampedParts,
      ...(labour > 0 ? { labour } : {}),
      ...(totalCost !== undefined ? { cost: totalCost } : {}),
      ...(!allKnown && unknown.length ? { unknown } : {}),
    }
    one.whole = nextMake
    Object.assign(one, slim(was, nextMake))

    // Also stamp the finished batch created in the same transaction when cost is known.
    if (totalCost !== undefined && now.batch && (now.done ?? 0) > 0) {
      const batchStep = step.find((s) => s.of === 'batch' && s.item === now.batch && s.whole)
      if (batchStep) {
        const b = batchStep.whole as Batch
        const nextBatch: Batch = {
          ...b,
          cents: Math.round(totalCost / now.done!),
          total: totalCost,
        }
        batchStep.whole = nextBatch
        Object.assign(batchStep, slim(batchStep.had, nextBatch))
      }
    }
  }
}
