import { currency, identifier, minor, OrderError } from "./money.ts"
import { authorize, type Access } from "./policy.ts"
import { changeSale, type SaleCommand, type SaleContext, type Shop } from "./sales.ts"
import { instant } from "./time.ts"

export type ReversalKind = "refund" | "return" | "void"
export type ReversalRequest = {
  key: string; kind: ReversalKind; sale: string; amountMinor: bigint; currency: string
  requesterId: string; cashierId: string; creatorId?: string; reason: string; at: string
}
export type ReversalApproval = ReversalRequest & { approverId: string | null }
/** An amount above its threshold needs a second person. A kind without a threshold uses zero. */
export type DutyPolicy = { thresholds?: Partial<Record<ReversalKind, bigint>>; separateCreator?: boolean }
export type DutyCode = "self-approval" | "missing-approver" | "missing-creator" | "missing-reason" | "duplicate-key" | "invalid-request"

export class DutyRefusal extends OrderError {
  readonly code: DutyCode
  constructor(code: DutyCode) {
    super(code)
    this.code = code
  }
}
function must(condition: unknown, code: DutyCode): asserts condition {
  if (!condition) throw new DutyRefusal(code)
}

/** Returns the log with one new row. Save it together with the refund, return or void. */
export function approveReversal(log: readonly ReversalApproval[], request: ReversalRequest, approver: Access | null,
                                policy: DutyPolicy = {}): readonly ReversalApproval[] {
  const { key, kind, sale, requesterId, cashierId, creatorId } = request
  for (const id of [key, sale, requesterId, cashierId]) identifier(id)
  if (creatorId !== undefined) identifier(creatorId)
  currency(request.currency)
  instant(request.at)
  must(["refund", "return", "void"].includes(kind), "invalid-request")
  const reason = typeof request.reason === "string" ? request.reason.trim() : ""
  must(reason.length >= 3 && reason.length <= 500, "missing-reason")
  must(!log.some(row => row.key === key), "duplicate-key")
  const earlier = log.filter(row => row.sale === sale)
  must(earlier.every(row => row.currency === request.currency), "invalid-request")
  // Count what this sale already gave back, so small slices cannot stay under the threshold.
  const total = earlier.reduce((sum, row) => sum + row.amountMinor, minor(request.amountMinor))
  let approverId: string | null = null
  if (approver || total > minor(policy.thresholds?.[kind] ?? 0n)) {
    must(approver, "missing-approver")
    must(approver.actor !== requesterId && approver.actor !== cashierId, "self-approval")
    if (policy.separateCreator) {
      must(creatorId, "missing-creator")
      must(approver.actor !== creatorId, "self-approval")
    }
    approverId = authorize(approver, kind === "void" ? "void" : "credit")
  }
  return [...log, Object.freeze({ ...request, reason, approverId })]
}

/** The two-person door to `changeSale` for a void or a credit note. The amount and cashier come from the sale and
 * the signed-in actor, never from the request. Publish both results together. */
export function reverseSale(current: Shop, log: readonly ReversalApproval[], id: string,
                            cmd: Extract<SaleCommand, { action: "void" | "credit" }>, ctx: SaleContext,
                            request: Pick<ReversalRequest, "key" | "requesterId" | "creatorId" | "reason">,
                            approver: Access | null, policy: DutyPolicy = {}) {
  must(cmd.action === "void" || cmd.action === "credit", "invalid-request")
  const shop = changeSale(current, id, cmd, ctx), sale = shop.sales.get(id)!
  const approvals = approveReversal(log, { ...request, sale: id, at: ctx.at, cashierId: ctx.actor,
    kind: cmd.action === "void" ? "void" : "return", currency: sale.quote.currency,
    amountMinor: cmd.action === "void" ? sale.quote.totalMinor : sale.credits.at(-1)!.totalMinor }, approver, policy)
  return { shop, approvals }
}
