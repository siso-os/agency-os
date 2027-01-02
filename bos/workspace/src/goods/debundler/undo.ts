// origin: siso build. Non-destructive debundle preview, immutable receipt apply, and 7-day
// fail-closed guarded undo with post-split child activity protection and audited owner overrides.
import { foldVi } from '../../base/fold.ts'
import {
  inspectBundledVariant,
  type DebundleCandidate,
  type DebundleRuleId,
  type DetectBundledVariantsOptions,
  type VariantSplitRuleId,
} from './detect.ts'

export const UNDO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
export const RECEIPT_SCHEMA = 'agency-os.sku-debundler-receipt/1' as const
const MIN_OVERRIDE_REASON_LENGTH = 10

export interface CatalogSkuRecord {
  id: string
  name: string
  code: string
  price?: number
  stock?: number
  family?: string
  archived?: boolean
  parentId?: string
  attributes?: Record<string, unknown>
  updatedAt?: number
}

export interface ChildActivityRecord {
  childId: string
  /** Sales / order line references recorded on this child after split. */
  salesCount?: number
  /** Inventory / stock ledger movements recorded on this child after split. */
  stockMovements?: number
  /** Accounting / invoice / journal ledger references on this child after split. */
  ledgerRefs?: number
  /** Explicit flag indicating manual edits after split. */
  editedAfterSplit?: boolean
  /** Optional human-readable notes describing the activity. */
  details?: string[]
}

export type DebundlePreviewWarningCode =
  | 'PARENT_HAS_STOCK'
  | 'CODE_COLLISION_RESOLVED'
  | 'LOW_CONFIDENCE'
  | 'LARGE_EXPANSION'
  | 'NOT_SPLITTABLE'

export interface DebundlePreviewWarning {
  code: DebundlePreviewWarningCode
  message: string
  field?: string
}

export interface ProposedChildDiff {
  childId: string
  variantLabel: string
  name: string
  code: string
  parentId: string
  family: string
  rule: VariantSplitRuleId
  stock: number
  price?: number
}

export interface DebundlePreview {
  ok: boolean
  parent: Readonly<CatalogSkuRecord>
  candidate: DebundleCandidate
  diff: {
    parentAction: 'archive_parent' | 'keep_parent' | 'none'
    parentBefore: Readonly<CatalogSkuRecord>
    parentAfter: Readonly<CatalogSkuRecord> | null
    childrenToCreate: readonly ProposedChildDiff[]
  }
  warnings: readonly DebundlePreviewWarning[]
}

export interface PlanDebundlePreviewOptions {
  detectOptions?: DetectBundledVariantsOptions
  /** Optional existing catalog SKUs to detect and resolve SKU code collisions in preview. */
  existingCatalog?: readonly CatalogSkuRecord[]
  /** Whether applying archives the parent SKU (default: true). */
  archiveParent?: boolean
  /** Optional deterministic child ID generator. */
  makeChildId?: (parent: CatalogSkuRecord, index: number, proposedCode: string) => string
}

export interface DebundleUndoAudit {
  readonly undoneAt: number
  readonly undoneBy: string
  readonly overridden: boolean
  readonly overrideReason?: string
  readonly overriddenChildIds?: readonly string[]
}

export interface DebundleReceipt {
  readonly receiptId: string
  readonly schema: typeof RECEIPT_SCHEMA
  readonly parentId: string
  readonly appliedAt: number
  readonly appliedBy: string
  readonly undoDeadlineAt: number
  readonly parentSnapshot: Readonly<CatalogSkuRecord>
  readonly childIds: readonly string[]
  readonly childSnapshots: readonly Readonly<CatalogSkuRecord>[]
  readonly rulesApplied: readonly DebundleRuleId[]
  readonly status: 'applied' | 'undone'
  readonly undoAudit?: Readonly<DebundleUndoAudit>
}

export interface ApplyDebundleOptions {
  appliedBy: string
  now?: number
  receiptId?: string
}

export interface ApplyDebundleResult {
  ok: true
  catalog: CatalogSkuRecord[]
  receipt: DebundleReceipt
  createdChildren: readonly CatalogSkuRecord[]
}

export type UndoRefusalCode =
  | 'UNDO_WINDOW_EXPIRED'
  | 'ALREADY_UNDONE'
  | 'CHILD_HAS_ACTIVITY'
  | 'INVALID_OVERRIDE_REASON'
  | 'OWNER_REQUIRED_FOR_OVERRIDE'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_ACTOR'

export interface UndoDebundleOptions {
  now: number
  actorId: string
  actorRole?: 'owner' | 'manager' | 'staff'
  /** Post-split child activity records (sales, stock movements, ledger refs). */
  childActivity?: readonly ChildActivityRecord[]
  /**
   * Audited override ONLY for `CHILD_HAS_ACTIVITY`.
   * Requires `actorRole === 'owner'` and a descriptive reason (>= 10 chars).
   * Never bypasses `UNDO_WINDOW_EXPIRED` or `ALREADY_UNDONE`.
   */
  override?: {
    reason: string
  }
  /** Optional ledger set of receipt IDs already undone to block replaying stale receipt copies. */
  undoneReceiptIds?: ReadonlySet<string>
}

export type UndoDebundleResult =
  | {
      ok: true
      catalog: CatalogSkuRecord[]
      receipt: DebundleReceipt
      removedChildIds: readonly string[]
      restoredParent: Readonly<CatalogSkuRecord>
    }
  | {
      ok: false
      code: UndoRefusalCode
      message: string
      blockedChildIds?: readonly string[]
      activityDetails?: readonly { childId: string; reasons: string[] }[]
    }

export class DebundleOperationError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'DebundleOperationError'
    this.code = code
  }
}

function deepClone<T>(value: T): T {
  return structuredClone(value)
}

function deepFreeze<T>(value: T): Readonly<T> {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value)
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key])
    }
  }
  return value
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`
}

function deriveFamilyName(parent: CatalogSkuRecord, candidate: DebundleCandidate): string {
  if (parent.family && parent.family.trim()) return parent.family.trim()
  const firstSpan = candidate.spans[0]
  if (!firstSpan) return parent.name.trim()
  const before = parent.name.slice(0, firstSpan.start).trim()
  const after = parent.name.slice(firstSpan.end).trim()
  const combined = [before, firstSpan.sharedStem ?? '', after].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  return combined || parent.name.trim()
}

/**
 * Produces a non-destructive parent -> proposed child SKU diff with actionable warnings.
 * Never mutates the input SKU or existing catalog.
 */
export function planDebundlePreview(
  parent: CatalogSkuRecord,
  options: PlanDebundlePreviewOptions = {},
): DebundlePreview {
  const parentBefore = deepFreeze(deepClone(parent))
  const candidate = inspectBundledVariant(
    { id: parent.id, name: parent.name, code: parent.code },
    options.detectOptions,
  )

  if (!candidate.shouldSplit || candidate.proposedVariants.length < 2) {
    return {
      ok: false,
      parent: parentBefore,
      candidate,
      diff: {
        parentAction: 'none',
        parentBefore,
        parentAfter: null,
        childrenToCreate: [],
      },
      warnings: [
        {
          code: 'NOT_SPLITTABLE',
          message: candidate.reason,
        },
      ],
    }
  }

  const warnings: DebundlePreviewWarning[] = []
  if ((parent.stock ?? 0) > 0) {
    warnings.push({
      code: 'PARENT_HAS_STOCK',
      field: 'stock',
      message: `Parent SKU "${parent.code || parent.id}" has ${parent.stock} units in stock; proposed children initialize at 0 stock until allocated.`,
    })
  }
  if (candidate.confidence < 0.75) {
    warnings.push({
      code: 'LOW_CONFIDENCE',
      message: `Detection confidence is ${candidate.confidence}; review child names before applying.`,
    })
  }
  if (candidate.proposedVariants.length > 10) {
    warnings.push({
      code: 'LARGE_EXPANSION',
      message: `Splitting creates ${candidate.proposedVariants.length} child SKUs; verify variant axes before applying.`,
    })
  }

  const existingCodes = new Set(
    (options.existingCatalog ?? [])
      .filter((sku) => !sku.archived && sku.id !== parent.id)
      .map((sku) => foldVi(sku.code))
      .filter(Boolean),
  )

  const family = deriveFamilyName(parent, candidate)
  const makeChildId = options.makeChildId ?? ((p, index) => `${p.id}__v${index + 1}`)
  const childrenToCreate: ProposedChildDiff[] = []

  for (let i = 0; i < candidate.proposedVariants.length; i += 1) {
    const variant = candidate.proposedVariants[i]!
    let code = variant.proposedCode
    if (existingCodes.has(foldVi(code))) {
      let n = 2
      while (existingCodes.has(foldVi(`${variant.proposedCode}-${n}`))) {
        n += 1
      }
      code = `${variant.proposedCode}-${n}`
      warnings.push({
        code: 'CODE_COLLISION_RESOLVED',
        field: 'code',
        message: `Proposed code "${variant.proposedCode}" collided with an existing SKU; resolved to "${code}".`,
      })
    }
    existingCodes.add(foldVi(code))

    childrenToCreate.push({
      childId: makeChildId(parent, i, code),
      variantLabel: variant.variantLabel,
      name: variant.proposedName,
      code,
      parentId: parent.id,
      family,
      rule: variant.rule,
      stock: 0,
      ...(parent.price !== undefined ? { price: parent.price } : {}),
    })
  }

  const archiveParent = options.archiveParent !== false
  const parentAction: 'archive_parent' | 'keep_parent' = archiveParent ? 'archive_parent' : 'keep_parent'
  const parentAfter: CatalogSkuRecord = {
    ...deepClone(parent),
    family,
    ...(archiveParent ? { archived: true } : {}),
  }

  return {
    ok: true,
    parent: parentBefore,
    candidate,
    diff: {
      parentAction,
      parentBefore,
      parentAfter: deepFreeze(parentAfter),
      childrenToCreate: deepFreeze(childrenToCreate),
    },
    warnings: deepFreeze(warnings),
  }
}

/**
 * Applies a validated debundle preview to a catalog (pure, non-mutating) and returns
 * an immutable `DebundleReceipt` recording `appliedAt`, `undoDeadlineAt = appliedAt + 7 days`,
 * `parentSnapshot`, and created `childIds`.
 */
export function applyDebundle(
  catalog: readonly CatalogSkuRecord[],
  preview: DebundlePreview,
  options: ApplyDebundleOptions,
): ApplyDebundleResult {
  if (!preview.ok || preview.diff.childrenToCreate.length < 2) {
    throw new DebundleOperationError('PREVIEW_NOT_APPLICABLE', 'Cannot apply a non-splittable debundle preview.')
  }
  const appliedBy = options.appliedBy?.trim()
  if (!appliedBy) {
    throw new DebundleOperationError('INVALID_ACTOR', 'appliedBy must be a non-empty actor identifier.')
  }
  const appliedAt = options.now ?? Date.now()
  if (typeof appliedAt !== 'number' || !Number.isFinite(appliedAt) || appliedAt < 0) {
    throw new DebundleOperationError('INVALID_TIMESTAMP', 'appliedAt timestamp must be a finite non-negative number.')
  }

  const parentIndex = catalog.findIndex((sku) => sku.id === preview.parent.id)
  if (parentIndex < 0) {
    throw new DebundleOperationError('PARENT_NOT_FOUND', `Parent SKU "${preview.parent.id}" was not found in catalog.`)
  }
  const currentParent = catalog[parentIndex]!
  const existingIds = new Set(catalog.map((sku) => sku.id))
  for (const child of preview.diff.childrenToCreate) {
    if (existingIds.has(child.childId)) {
      throw new DebundleOperationError('CHILD_ID_CONFLICT', `Child SKU ID "${child.childId}" already exists in catalog.`)
    }
  }

  const parentSnapshot = deepClone(currentParent)
  const updatedParent: CatalogSkuRecord = {
    ...deepClone(currentParent),
    family: preview.diff.parentAfter?.family ?? currentParent.family,
    ...(preview.diff.parentAction === 'archive_parent' ? { archived: true } : {}),
    updatedAt: appliedAt,
  }

  const createdChildren: CatalogSkuRecord[] = preview.diff.childrenToCreate.map((child) => ({
    id: child.childId,
    name: child.name,
    code: child.code,
    family: child.family,
    parentId: parentSnapshot.id,
    stock: child.stock,
    archived: false,
    ...(child.price !== undefined ? { price: child.price } : {}),
    ...(parentSnapshot.attributes ? { attributes: deepClone(parentSnapshot.attributes) } : {}),
    updatedAt: appliedAt,
  }))

  const nextCatalog: CatalogSkuRecord[] = [
    ...catalog.slice(0, parentIndex).map((s) => deepClone(s)),
    updatedParent,
    ...catalog.slice(parentIndex + 1).map((s) => deepClone(s)),
    ...createdChildren.map((c) => deepClone(c)),
  ]

  const receiptId = options.receiptId?.trim() || `debundle_${parentSnapshot.id}_${appliedAt}`
  const receipt: DebundleReceipt = deepFreeze({
    receiptId,
    schema: RECEIPT_SCHEMA,
    parentId: parentSnapshot.id,
    appliedAt,
    appliedBy,
    undoDeadlineAt: appliedAt + UNDO_WINDOW_MS,
    parentSnapshot,
    childIds: createdChildren.map((c) => c.id),
    childSnapshots: createdChildren.map((c) => deepClone(c)),
    rulesApplied: [...preview.candidate.rulesApplied],
    status: 'applied',
  })

  return {
    ok: true,
    catalog: nextCatalog,
    receipt,
    createdChildren: createdChildren.map((c) => deepClone(c)),
  }
}

function collectChildActivityIssues(
  catalog: readonly CatalogSkuRecord[],
  receipt: DebundleReceipt,
  externalActivity: readonly ChildActivityRecord[],
): { childId: string; reasons: string[] }[] {
  const byId = new Map(catalog.map((sku) => [sku.id, sku]))
  const snapshotById = new Map(receipt.childSnapshots.map((snap) => [snap.id, snap]))
  const activityById = new Map<string, ChildActivityRecord[]>()

  for (const act of externalActivity) {
    const list = activityById.get(act.childId) ?? []
    list.push(act)
    activityById.set(act.childId, list)
  }

  const issues: { childId: string; reasons: string[] }[] = []

  for (const childId of receipt.childIds) {
    const reasons: string[] = []
    const current = byId.get(childId)
    const snap = snapshotById.get(childId)

    // Check external ledger / sales / stock activity records.
    for (const act of activityById.get(childId) ?? []) {
      if ((act.salesCount ?? 0) > 0) reasons.push(`${act.salesCount} post-split sale(s)`)
      if ((act.stockMovements ?? 0) > 0) reasons.push(`${act.stockMovements} stock movement(s)`)
      if ((act.ledgerRefs ?? 0) > 0) reasons.push(`${act.ledgerRefs} ledger reference(s)`)
      if (act.editedAfterSplit) reasons.push('edited after split')
      for (const detail of act.details ?? []) {
        if (detail.trim()) reasons.push(detail.trim())
      }
    }

    // Check catalog drift against the immutable child snapshot recorded at apply time.
    if (!current) {
      reasons.push('child SKU missing or deleted after split')
    } else if (snap) {
      if (current.name !== snap.name) reasons.push('name modified after split')
      if (current.code !== snap.code) reasons.push('code modified after split')
      if (current.price !== snap.price) reasons.push('price modified after split')
      if (current.stock !== snap.stock) reasons.push(`stock changed (${snap.stock ?? 0} -> ${current.stock ?? 0})`)
      if (Boolean(current.archived) !== Boolean(snap.archived)) reasons.push('archive state modified after split')
      if (current.family !== snap.family) reasons.push('family modified after split')
      if (canonicalJson(current.attributes ?? null) !== canonicalJson(snap.attributes ?? null)) {
        reasons.push('attributes modified after split')
      }
      if (typeof current.updatedAt === 'number' && current.updatedAt > receipt.appliedAt) {
        reasons.push('record updated after split')
      }
    }

    if (reasons.length > 0) {
      issues.push({ childId, reasons: [...new Set(reasons)] })
    }
  }

  return issues
}

/**
 * Reverses a debundle receipt cleanly within the 7-day window.
 *
 * Fails closed when:
 * - The receipt has already been undone (`ALREADY_UNDONE`)
 * - `now > receipt.undoDeadlineAt` (`UNDO_WINDOW_EXPIRED`)
 * - Any child SKU has post-split sales, stock, ledger, or catalog mutations (`CHILD_HAS_ACTIVITY`),
 *   unless explicitly overridden by an owner with an audited reason (>= 10 characters).
 */
export function undoDebundle(
  catalog: readonly CatalogSkuRecord[],
  receipt: DebundleReceipt,
  options: UndoDebundleOptions,
): UndoDebundleResult {
  if (
    receipt.status === 'undone'
    || receipt.undoAudit !== undefined
    || options.undoneReceiptIds?.has(receipt.receiptId)
  ) {
    return {
      ok: false,
      code: 'ALREADY_UNDONE',
      message: `Debundle receipt "${receipt.receiptId}" has already been undone.`,
    }
  }

  const actorId = options.actorId?.trim()
  if (!actorId) {
    return {
      ok: false,
      code: 'INVALID_ACTOR',
      message: 'actorId must be a non-empty actor identifier.',
    }
  }

  if (typeof options.now !== 'number' || !Number.isFinite(options.now) || options.now < receipt.appliedAt) {
    return {
      ok: false,
      code: 'INVALID_TIMESTAMP',
      message: `Undo timestamp (${options.now}) must be a finite timestamp >= appliedAt (${receipt.appliedAt}).`,
    }
  }

  if (options.now > receipt.undoDeadlineAt) {
    return {
      ok: false,
      code: 'UNDO_WINDOW_EXPIRED',
      message: `7-day undo window expired at ${receipt.undoDeadlineAt} (requested at ${options.now}).`,
    }
  }

  const activityIssues = collectChildActivityIssues(catalog, receipt, options.childActivity ?? [])
  const blockedChildIds = activityIssues.map((a) => a.childId)
  let overridden = false
  let overrideReason: string | undefined

  if (activityIssues.length > 0) {
    if (!options.override) {
      return {
        ok: false,
        code: 'CHILD_HAS_ACTIVITY',
        message: `Cannot undo debundle "${receipt.receiptId}": ${activityIssues.length} child SKU(s) have post-split activity or mutations.`,
        blockedChildIds,
        activityDetails: activityIssues,
      }
    }

    if (options.actorRole !== 'owner') {
      return {
        ok: false,
        code: 'OWNER_REQUIRED_FOR_OVERRIDE',
        message: 'Overriding post-split child activity requires actorRole="owner".',
        blockedChildIds,
        activityDetails: activityIssues,
      }
    }

    const trimmedReason = options.override.reason?.trim() ?? ''
    if (trimmedReason.length < MIN_OVERRIDE_REASON_LENGTH) {
      return {
        ok: false,
        code: 'INVALID_OVERRIDE_REASON',
        message: `Audited owner override reason must be at least ${MIN_OVERRIDE_REASON_LENGTH} characters.`,
        blockedChildIds,
        activityDetails: activityIssues,
      }
    }

    overridden = true
    overrideReason = trimmedReason
  }

  const childIdSet = new Set(receipt.childIds)
  const restoredParent = deepClone(receipt.parentSnapshot)
  let parentRestored = false

  const nextCatalog: CatalogSkuRecord[] = []
  for (const sku of catalog) {
    if (childIdSet.has(sku.id)) continue
    if (sku.id === receipt.parentId) {
      nextCatalog.push(restoredParent)
      parentRestored = true
    } else {
      nextCatalog.push(deepClone(sku))
    }
  }
  if (!parentRestored) {
    nextCatalog.push(restoredParent)
  }

  const undoAudit: DebundleUndoAudit = {
    undoneAt: options.now,
    undoneBy: actorId,
    overridden,
    ...(overridden ? { overrideReason, overriddenChildIds: blockedChildIds } : {}),
  }

  const nextReceipt: DebundleReceipt = deepFreeze({
    ...deepClone(receipt),
    status: 'undone',
    undoAudit,
  })

  return {
    ok: true,
    catalog: nextCatalog,
    receipt: nextReceipt,
    removedChildIds: [...receipt.childIds],
    restoredParent: deepFreeze(deepClone(restoredParent)),
  }
}
