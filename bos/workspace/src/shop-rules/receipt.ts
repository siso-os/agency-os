import { allocateLandedCost } from "./allocator.ts"
import type { Allocation, AllocationOptions, Charge, ReceiptLine } from "./allocator.ts"
import { convertMinorUnits, FxLedger } from "./fx-ledger.ts"
import type { FxLookup, LineOverride, RateEntry } from "./fx-ledger.ts"

export type DraftLine = ReceiptLine & Readonly<{ fx?: Omit<FxLookup, "lineId"> }>
export type Draft = AllocationOptions & Readonly<{
  lines: readonly DraftLine[]
  charges: readonly Charge[]
}>
export type Lot = ReceiptLine & Readonly<{
  originalValueMinor: bigint
  fxRate?: RateEntry | LineOverride
  allocatedMinor: bigint
  totalCostMinor: bigint
  unitCostMinor: bigint
}>
export type CostSnapshot = Readonly<{
  lots: readonly Lot[]
  charges: readonly Charge[]
  allocation: Allocation
}>
export type OverlayStatus = "pending" | "approved" | "applied"
export type MarginOverlayProposal = Readonly<{
  id: string
  proposerId: string
  charges: readonly Charge[]
  allocation: Allocation
}> & (
  | Readonly<{ status: "pending" }>
  | Readonly<{ status: "approved" | "applied"; approverId: string }>
)

function freezeCharges(charges: readonly Charge[]) {
  return Object.freeze(charges.map(charge => Object.freeze({ ...charge })))
}

function compute(draft: Draft, ledger = new FxLedger()): CostSnapshot {
  const lines = draft.lines.map(({ fx, ...line }) => {
    const originalValueMinor = line.valueMinor
    if (fx === undefined) return { ...line, originalValueMinor }
    const fxRate = ledger.lookup({ ...fx, lineId: line.lineId })
    const valueMinor = convertMinorUnits(originalValueMinor, fxRate.rateScaled, fxRate.scale)
    return { ...line, originalValueMinor, valueMinor, fxRate }
  })
  const charges = freezeCharges(draft.charges)
  const allocation = allocateLandedCost(lines, charges, draft)
  const lots = lines.map((line, i) => {
    const { allocatedMinor } = allocation.lines[i]!
    const totalCostMinor = line.valueMinor + allocatedMinor
    return Object.freeze({
      ...line, allocatedMinor, totalCostMinor,
      unitCostMinor: convertMinorUnits(totalCostMinor, 1n, line.quantity),
    })
  })
  return Object.freeze({ lots: Object.freeze(lots), charges, allocation })
}

export function canTransition(status: OverlayStatus, action: "approve" | "apply",
                              proposerId: string, approverId: string): boolean {
  if (proposerId === approverId) return false
  return (status === "pending" && action === "approve") ||
         (status === "approved" && action === "apply")
}

export class Receipt {
  #snapshot: CostSnapshot
  #posted = false
  #proposals = new Map<string, MarginOverlayProposal>()

  constructor(draft: Draft, ledger?: FxLedger) {
    this.#snapshot = compute(draft, ledger)
  }

  get status(): "posted" | "draft" { return this.#posted ? "posted" : "draft" }
  get snapshot(): CostSnapshot { return this.#snapshot }
  get proposals(): readonly MarginOverlayProposal[] {
    return Object.freeze([...this.#proposals.values()])
  }

  edit(draft: Draft, ledger?: FxLedger): CostSnapshot {
    if (this.#posted) throw Error("RECEIPT_IMMUTABLE")
    this.#snapshot = compute(draft, ledger)
    return this.#snapshot
  }

  post(): CostSnapshot {
    if (this.#posted) throw Error("RECEIPT_IMMUTABLE")
    this.#posted = true
    return this.#snapshot
  }

  propose(id: string, proposerId: string, charges: readonly Charge[],
          options: AllocationOptions = {}): MarginOverlayProposal {
    if (!this.#posted) throw Error("RECEIPT_NOT_POSTED")
    if (!id.trim() || id !== id.trim() || this.#proposals.has(id) || !proposerId.trim() || !charges.length)
      throw Error("INVALID_PROPOSAL")
    const frozen = freezeCharges(charges)
    const allocation = allocateLandedCost(this.#snapshot.lots, frozen, options)
    const proposal = Object.freeze({
      id, proposerId: proposerId.trim(), status: "pending" as const, charges: frozen, allocation,
    })
    this.#proposals.set(id, proposal)
    return proposal
  }

  approve(id: string, actorId: string): MarginOverlayProposal {
    const proposal = this.#proposals.get(id)
    const approverId = actorId.trim()
    if (!proposal || !approverId) throw Error("INVALID_APPROVAL")
    if (!canTransition(proposal.status, "approve", proposal.proposerId, approverId))
      throw Error(proposal.proposerId === approverId ? "SELF_APPROVAL" : "INVALID_TRANSITION")
    const approved = Object.freeze({ ...proposal, status: "approved" as const, approverId })
    this.#proposals.set(id, approved)
    return approved
  }

  apply(id: string): MarginOverlayProposal {
    const proposal = this.#proposals.get(id)
    if (!proposal || proposal.status === "pending" ||
        !canTransition(proposal.status, "apply", proposal.proposerId, proposal.approverId))
      throw Error("INVALID_TRANSITION")
    const applied = Object.freeze({ ...proposal, status: "applied" as const })
    this.#proposals.set(id, applied)
    return applied
  }

  margin(lineId: string, saleUnitMinor: bigint) {
    const index = this.#snapshot.lots.findIndex(lot => lot.lineId === lineId)
    if (index === -1 || typeof saleUnitMinor !== "bigint" || saleUnitMinor < 0n)
      throw Error("INVALID_SALE")
    const lot = this.#snapshot.lots[index]!
    let overlayMinor = 0n
    for (const proposal of this.#proposals.values()) {
      if (proposal.status === "applied") overlayMinor += proposal.allocation.lines[index]!.allocatedMinor
    }
    const effectiveCostMinor = lot.totalCostMinor + overlayMinor
    const effectiveUnitCostMinor = convertMinorUnits(effectiveCostMinor, 1n, lot.quantity)
    const revenueMinor = saleUnitMinor * lot.quantity
    return Object.freeze({
      overlayMinor, effectiveCostMinor, effectiveUnitCostMinor, revenueMinor,
      grossMarginMinor: revenueMinor - effectiveCostMinor,
      unitMarginMinor: saleUnitMinor - effectiveUnitCostMinor,
    })
  }
}
