import { describe, expect, it } from 'vitest'
import {
  DebundleOperationError,
  UNDO_WINDOW_MS,
  applyDebundle,
  deduplicateSpans,
  detectBundledVariants,
  inspectBundledVariant,
  planDebundlePreview,
  undoDebundle,
  type CatalogSkuRecord,
  type DebundleInputItem,
  type VariantSpan,
} from './index.ts'

describe('SKU debundler: 8 false-positive-guarded variant detection rules', () => {
  it('Rule 1 (model prefix families): splits Model X1/X2/X3, Series A/B/C, shorthand, and alphanumeric families', () => {
    const model = inspectBundledVariant({ id: 'm1', name: 'Desk Lamp Model X1/X2/X3', code: 'LMP' })
    expect(model.shouldSplit).toBe(true)
    expect(model.primaryRule).toBe('model_prefix_family')
    expect(model.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Desk Lamp Model X1',
      'Desk Lamp Model X2',
      'Desk Lamp Model X3',
    ])
    expect(model.proposedVariants.map((v) => v.proposedCode)).toEqual(['LMP-X1', 'LMP-X2', 'LMP-X3'])

    const series = inspectBundledVariant({ id: 'm2', name: 'Series A/B/C', code: 'SER' })
    expect(series.shouldSplit).toBe(true)
    expect(series.primaryRule).toBe('model_prefix_family')
    expect(series.proposedVariants.map((v) => v.proposedName)).toEqual(['Series A', 'Series B', 'Series C'])

    const shorthand = inspectBundledVariant({ id: 'm3', name: 'Widget Model X1/2/3', code: 'WDG' })
    expect(shorthand.shouldSplit).toBe(true)
    expect(shorthand.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Widget Model X1',
      'Widget Model X2',
      'Widget Model X3',
    ])

    const viFamily = inspectBundledVariant({ id: 'm4', name: 'Đèn bàn Mẫu M1/M2/M3', code: 'DBN' })
    expect(viFamily.shouldSplit).toBe(true)
    expect(viFamily.primaryRule).toBe('model_prefix_family')
    expect(viFamily.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Đèn bàn Mẫu M1',
      'Đèn bàn Mẫu M2',
      'Đèn bàn Mẫu M3',
    ])

    const plusModel = inspectBundledVariant({ id: 'm5', name: 'Lamp K24/K24+', code: 'LMP' })
    expect(plusModel.shouldSplit).toBe(true)
    expect(plusModel.proposedVariants.map((v) => v.proposedName)).toEqual(['Lamp K24', 'Lamp K24+'])
  })

  it('Rule 2 (+ kit preservation): preserves Lamp + Shade, Combo A + B, and Vietnamese Bộ kits without splitting', () => {
    const kits: DebundleInputItem[] = [
      { id: 'k1', name: 'Lamp + Shade', code: 'KIT-LS' },
      { id: 'k2', name: 'Combo A + B', code: 'CMB-AB' },
      { id: 'k3', name: 'Bộ Đèn bàn + Đế gỗ', code: 'BO-DB' },
      { id: 'k4', name: 'Bottle + Mug + Lid', code: 'KIT-3' },
    ]

    // Default detectBundledVariants excludes preserved kits from split results.
    expect(detectBundledVariants(kits)).toEqual([])

    const lampKit = inspectBundledVariant(kits[0]!)
    expect(lampKit.disposition).toBe('preserve_kit')
    expect(lampKit.shouldSplit).toBe(false)
    expect(lampKit.primaryRule).toBe('plus_kit_preservation')
    expect(lampKit.kitComponents).toEqual(['Lamp', 'Shade'])

    const comboAB = inspectBundledVariant(kits[1]!)
    expect(comboAB.disposition).toBe('preserve_kit')
    expect(comboAB.kitComponents).toEqual(['A', 'B'])

    const viKit = inspectBundledVariant(kits[2]!)
    expect(viKit.disposition).toBe('preserve_kit')
    expect(viKit.kitComponents).toEqual(['Đèn bàn', 'Đế gỗ'])
  })

  it('Rule 3 (accessory exclusion): never splits EN or VI compatibility lists, while allowing audience clauses', () => {
    const accessories: DebundleInputItem[] = [
      { id: 'a1', name: 'Case for X1/X2/X3', code: 'CS-1' },
      { id: 'a2', name: 'Ốp dùng cho A/B/C', code: 'OP-1' },
      { id: 'a3', name: 'Vỏ bọc tương thích Series A/B/C', code: 'VB-1' },
      { id: 'a4', name: 'Cover compatible with Model X1/X2/X3', code: 'CV-1' },
      { id: 'a5', name: 'Túi đựng dành cho Air Mini / Air Pro', code: 'TD-1' },
      { id: 'a6', name: 'Stand fits V1/V2', code: 'ST-1' },
    ]

    expect(detectBundledVariants(accessories)).toEqual([])

    for (const acc of accessories) {
      const inspected = inspectBundledVariant(acc)
      expect(inspected.disposition, `expected exclude_accessory for ${acc.name}`).toBe('exclude_accessory')
      expect(inspected.shouldSplit).toBe(false)
      expect(inspected.primaryRule).toBe('accessory_exclusion')
    }

    // Audience phrases ("for Men", "cho Nam") are NOT compatibility clauses and MUST still split!
    const menShirt = inspectBundledVariant({ id: 'ok1', name: 'Cotton Shirt for Men S/M/L/XL', code: 'SHIRT' })
    expect(menShirt.shouldSplit).toBe(true)
    expect(menShirt.proposedVariants.map((v) => v.variantLabel)).toEqual(['S', 'M', 'L', 'XL'])

    const viShirt = inspectBundledVariant({ id: 'ok2', name: 'Áo thun cho Nam S/M/L', code: 'AO' })
    expect(viShirt.shouldSplit).toBe(true)
    expect(viShirt.proposedVariants.map((v) => v.variantLabel)).toEqual(['S', 'M', 'L'])

    // Accessory carrying its own size variants BEFORE the compatibility clause splits ONLY the size axis.
    const hybridAcc = inspectBundledVariant({ id: 'ok3', name: 'Fabric Sleeve S/M/L for Box Series 8/9', code: 'SLV' })
    expect(hybridAcc.shouldSplit).toBe(true)
    expect(hybridAcc.rulesApplied).toEqual(expect.arrayContaining(['size_capacity_list', 'accessory_exclusion']))
    expect(hybridAcc.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Fabric Sleeve S for Box Series 8/9',
      'Fabric Sleeve M for Box Series 8/9',
      'Fabric Sleeve L for Box Series 8/9',
    ])
  })

  it('Rule 4 (size / capacity lists): splits storage, apparel sizes, volumes, and guards fractions and RAM/ROM pairs', () => {
    const storage = inspectBundledVariant({ id: 's1', name: 'Widget 128GB/256GB/512GB', code: 'WDG' })
    expect(storage.shouldSplit).toBe(true)
    expect(storage.primaryRule).toBe('size_capacity_list')
    expect(storage.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Widget 128GB',
      'Widget 256GB',
      'Widget 512GB',
    ])

    const apparel = inspectBundledVariant({ id: 's2', name: 'Áo thun Cotton S/M/L/XL', code: 'TEE' })
    expect(apparel.shouldSplit).toBe(true)
    expect(apparel.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Áo thun Cotton S',
      'Áo thun Cotton M',
      'Áo thun Cotton L',
      'Áo thun Cotton XL',
    ])

    const ml = inspectBundledVariant({ id: 's3', name: 'Bottle 30ml/50ml', code: 'BTL' })
    expect(ml.shouldSplit).toBe(true)
    expect(ml.proposedVariants.map((v) => v.proposedName)).toEqual(['Bottle 30ml', 'Bottle 50ml'])

    const liters = inspectBundledVariant({ id: 's4', name: 'Pitcher 1L/2L', code: 'PTC' })
    expect(liters.shouldSplit).toBe(true)
    expect(liters.proposedVariants.map((v) => v.proposedName)).toEqual(['Pitcher 1L', 'Pitcher 2L'])

    const shorthandStorage = inspectBundledVariant({ id: 's5', name: 'Widget 128/256/512GB', code: 'WDG2' })
    expect(shorthandStorage.shouldSplit).toBe(true)
    expect(shorthandStorage.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Widget 128GB',
      'Widget 256GB',
      'Widget 512GB',
    ])

    // False-positive guards: single RAM/Storage spec & fractional measure must NOT split.
    expect(inspectBundledVariant({ id: 'fp1', name: 'Widget 8GB/256GB' }).shouldSplit).toBe(false)
    expect(inspectBundledVariant({ id: 'fp2', name: 'Measuring Cup 1/2L' }).shouldSplit).toBe(false)
  })

  it('Rule 5 (version pairs): splits V1/V2, Gen 2/Gen 3, WiFi/5G, Pro/Max, and Vietnamese generations', () => {
    const vPair = inspectBundledVariant({ id: 'v1', name: 'Desk Lamp V1/V2', code: 'LMP' })
    expect(vPair.shouldSplit).toBe(true)
    expect(vPair.primaryRule).toBe('version_pair')
    expect(vPair.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Desk Lamp V1',
      'Desk Lamp V2',
    ])

    const genPair = inspectBundledVariant({ id: 'v2', name: 'Widget Gen 2/Gen 3', code: 'WDG' })
    expect(genPair.shouldSplit).toBe(true)
    expect(genPair.primaryRule).toBe('version_pair')
    expect(genPair.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Widget Gen 2',
      'Widget Gen 3',
    ])

    const netPair = inspectBundledVariant({ id: 'v3', name: 'Clock WiFi/5G', code: 'CLK' })
    expect(netPair.shouldSplit).toBe(true)
    expect(netPair.primaryRule).toBe('version_pair')
    expect(netPair.proposedVariants.map((v) => v.proposedName)).toEqual(['Clock WiFi', 'Clock 5G'])

    const tierPair = inspectBundledVariant({ id: 'v4', name: 'Notebook Pro/Max', code: 'NBK' })
    expect(tierPair.shouldSplit).toBe(true)
    expect(tierPair.primaryRule).toBe('version_pair')
    expect(tierPair.proposedVariants.map((v) => v.proposedName)).toEqual(['Notebook Pro', 'Notebook Max'])

    const viGen = inspectBundledVariant({ id: 'v5', name: 'Hộp đựng Thế Hệ 2 / Thế Hệ 3', code: 'HD' })
    expect(viGen.shouldSplit).toBe(true)
    expect(viGen.primaryRule).toBe('version_pair')
    expect(viGen.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Hộp đựng Thế Hệ 2',
      'Hộp đựng Thế Hệ 3',
    ])
  })

  it('Rule 6 (numeric opt-in): blocks 20x30cm, 12/24V, 50/60Hz, 16:9 by default and honors explicit opt-in', () => {
    const specs: DebundleInputItem[] = [
      { id: 'n1', name: 'Flat Tray 20x30cm', code: 'TR-1' },
      { id: 'n2', name: 'Desk Fan 12/24V', code: 'FN-1' },
      { id: 'n3', name: 'Desk Lamp 50/60Hz', code: 'LP-1' },
      { id: 'n4', name: 'Wall Frame 16:9', code: 'FR-1' },
      { id: 'n5', name: 'Widget 2.4/5GHz', code: 'WG-1' },
    ]

    expect(detectBundledVariants(specs)).toEqual([])
    for (const item of specs) {
      const res = inspectBundledVariant(item)
      expect(res.disposition, `expected skip_physical_spec for ${item.name}`).toBe('skip_physical_spec')
      expect(res.shouldSplit).toBe(false)
      expect(res.primaryRule).toBe('numeric_opt_in')
    }

    // Explicit token opt-in splits ONLY the opted-in voltage pair, leaving 50/60Hz and 20x30cm untouched.
    const opted = detectBundledVariants(specs, { numericOptInTokens: ['12V', '24V'] })
    expect(opted.map((c) => c.id)).toEqual(['n2'])
    expect(opted[0]!.primaryRule).toBe('numeric_opt_in')
    expect(opted[0]!.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Desk Fan 12V',
      'Desk Fan 24V',
    ])

    // General numeric opt-in splits slash-separated electrical specs but STILL never splits dimensions or ratios.
    const generalOpt = detectBundledVariants(specs, { allowNumericVariants: true })
    const generalIds = generalOpt.map((c) => c.id)
    expect(generalIds).toContain('n2')
    expect(generalIds).toContain('n3')
    expect(generalIds).not.toContain('n1')
    expect(generalIds).not.toContain('n4')

    // Valid variant spans alongside physical specs still split cleanly while preserving the spec verbatim.
    const mixed = inspectBundledVariant({ id: 'n6', name: 'Desk Lamp 12/24V 50/60Hz V1/V2', code: 'LP-2' })
    expect(mixed.shouldSplit).toBe(true)
    expect(mixed.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Desk Lamp 12/24V 50/60Hz V1',
      'Desk Lamp 12/24V 50/60Hz V2',
    ])
  })

  it('Rule 7 (suffix stems): splits shared-stem variant tails like Air Mini / Air Pro and multi-word prefixes', () => {
    const air = inspectBundledVariant({ id: 'st1', name: 'Air Mini / Air Pro', code: 'AIR' })
    expect(air.shouldSplit).toBe(true)
    expect(air.primaryRule).toBe('suffix_stem')
    expect(air.spans[0]?.sharedStem).toBe('Air')
    expect(air.proposedVariants.map((v) => v.proposedName)).toEqual(['Air Mini', 'Air Pro'])

    const prefixed = inspectBundledVariant({ id: 'st2', name: 'Desk Lamp Home Mini / Home Max / Home Plus', code: 'LMP' })
    expect(prefixed.shouldSplit).toBe(true)
    expect(prefixed.primaryRule).toBe('suffix_stem')
    expect(prefixed.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Desk Lamp Home Mini',
      'Desk Lamp Home Max',
      'Desk Lamp Home Plus',
    ])

    const viStem = inspectBundledVariant({ id: 'st3', name: 'Bình nước Slim 350 / Slim 500', code: 'BN' })
    expect(viStem.shouldSplit).toBe(true)
    expect(viStem.primaryRule).toBe('suffix_stem')
    expect(viStem.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Bình nước Slim 350',
      'Bình nước Slim 500',
    ])
  })

  it('Rule 8 (nested-span deduplication): keeps longest non-overlapping spans in deterministic stable order', () => {
    // Nested overlap: "Model X1/X2/X3" (0..14) subsumes "X1/X2/X3" (6..14).
    const nested = inspectBundledVariant({ id: 'd1', name: 'Model X1/X2/X3', code: 'MOD' })
    expect(nested.shouldSplit).toBe(true)
    expect(nested.spans).toHaveLength(1)
    expect(nested.spans[0]!.raw).toBe('Model X1/X2/X3')
    expect(nested.dedupedSpanCount).toBeGreaterThanOrEqual(1)
    expect(nested.rulesApplied).toContain('nested_span_dedup')

    // Non-overlapping multi-axis combination stays deterministic left-to-right.
    const multiAxis = inspectBundledVariant({ id: 'd2', name: 'Widget Air Mini / Air Pro 128GB/256GB', code: 'WDG' })
    expect(multiAxis.shouldSplit).toBe(true)
    expect(multiAxis.spans).toHaveLength(2)
    expect(multiAxis.spans.map((s) => s.rule)).toEqual(['suffix_stem', 'size_capacity_list'])
    expect(multiAxis.proposedVariants.map((v) => v.proposedName)).toEqual([
      'Widget Air Mini 128GB',
      'Widget Air Mini 256GB',
      'Widget Air Pro 128GB',
      'Widget Air Pro 256GB',
    ])

    // Direct deduplicateSpans determinism test: input order permutation produces identical output.
    const synthetic: VariantSpan[] = [
      { rule: 'version_pair', start: 7, end: 14, raw: 'Pro/Max', variants: ['Pro', 'Max'], confidence: 0.87 },
      { rule: 'model_prefix_family', start: 0, end: 14, raw: 'Series Pro/Max', variants: ['Series Pro', 'Series Max'], confidence: 0.9 },
      { rule: 'size_capacity_list', start: 15, end: 26, raw: '128GB/256GB', variants: ['128GB', '256GB'], confidence: 0.88 },
    ]
    const forward = deduplicateSpans(synthetic)
    const reversed = deduplicateSpans([...synthetic].reverse())
    expect(forward).toEqual(reversed)
    expect(forward.dedupedCount).toBe(1)
    expect(forward.spans.map((s) => s.raw)).toEqual(['Series Pro/Max', '128GB/256GB'])
  })

  it('handles NFC and NFD Vietnamese identically, ignores already-set items, and ignores common abbreviations', () => {
    const nfc = 'Ốp dùng cho A/B/C'.normalize('NFC')
    const nfd = 'Ốp dùng cho A/B/C'.normalize('NFD')
    expect(inspectBundledVariant({ id: 'u1', name: nfc }).disposition).toBe('exclude_accessory')
    expect(inspectBundledVariant({ id: 'u2', name: nfd }).disposition).toBe('exclude_accessory')

    expect(inspectBundledVariant({ id: 'set1', name: 'Series A/B/C', isSet: true }).shouldSplit).toBe(false)
    expect(inspectBundledVariant({ id: 'ab1', name: 'AC/DC Lamp' }).shouldSplit).toBe(false)
    expect(inspectBundledVariant({ id: 'ab2', name: 'Toggle Switch ON/OFF' }).shouldSplit).toBe(false)
    expect(inspectBundledVariant({ id: 'cl1', name: 'Plain Mug 350ml' }).shouldSplit).toBe(false)
  })
})

describe('SKU debundler: preview, immutable apply receipt, and 7-day fail-closed undo', () => {
  const baseCatalog: CatalogSkuRecord[] = [
    {
      id: 'sku-parent',
      name: 'Widget 128GB/256GB/512GB',
      code: 'WDG',
      price: 120_000,
      stock: 9,
      attributes: { material: 'steel' },
    },
    {
      id: 'sku-existing',
      name: 'Widget 128GB Previous',
      code: 'WDG-128GB',
      price: 110_000,
      stock: 2,
    },
  ]

  it('planDebundlePreview builds non-destructive diff with stock and code-collision warnings', () => {
    const parentBefore = structuredClone(baseCatalog[0]!)
    const preview = planDebundlePreview(baseCatalog[0]!, { existingCatalog: baseCatalog })

    expect(preview.ok).toBe(true)
    expect(preview.diff.parentAction).toBe('archive_parent')
    expect(preview.diff.parentAfter?.archived).toBe(true)
    expect(preview.diff.childrenToCreate).toHaveLength(3)
    expect(preview.diff.childrenToCreate.map((c) => c.code)).toEqual([
      'WDG-128GB-2',
      'WDG-256GB',
      'WDG-512GB',
    ])
    expect(preview.diff.childrenToCreate.every((c) => c.stock === 0)).toBe(true)
    expect(preview.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['PARENT_HAS_STOCK', 'CODE_COLLISION_RESOLVED']),
    )

    // Non-destructive guarantee: original parent was not mutated.
    expect(baseCatalog[0]).toEqual(parentBefore)

    // Non-splittable kit returns ok=false with NOT_SPLITTABLE warning.
    const kitPreview = planDebundlePreview({ id: 'k', name: 'Lamp + Shade', code: 'KIT' })
    expect(kitPreview.ok).toBe(false)
    expect(kitPreview.diff.parentAction).toBe('none')
    expect(kitPreview.warnings[0]?.code).toBe('NOT_SPLITTABLE')
  })

  it('applyDebundle creates an immutable 7-day receipt and valid undo within 7 days restores exact parent snapshot', () => {
    const appliedAt = Date.UTC(2027, 0, 1, 9, 0, 0)
    const preview = planDebundlePreview(baseCatalog[0]!, { existingCatalog: baseCatalog })
    const applied = applyDebundle(baseCatalog, preview, { appliedBy: 'user-owner', now: appliedAt })

    expect(applied.ok).toBe(true)
    expect(applied.receipt.appliedAt).toBe(appliedAt)
    expect(applied.receipt.undoDeadlineAt).toBe(appliedAt + UNDO_WINDOW_MS)
    expect(applied.receipt.childIds).toEqual(['sku-parent__v1', 'sku-parent__v2', 'sku-parent__v3'])
    expect(applied.receipt.parentSnapshot).toEqual(baseCatalog[0])
    expect(Object.isFrozen(applied.receipt)).toBe(true)
    expect(Object.isFrozen(applied.receipt.parentSnapshot)).toBe(true)
    expect(Object.isFrozen(applied.receipt.childIds)).toBe(true)

    // Applying a non-splittable preview fails closed.
    const badPreview = planDebundlePreview({ id: 'bad', name: 'Case for X1/X2/X3', code: 'CS' })
    expect(() => applyDebundle(baseCatalog, badPreview, { appliedBy: 'user-owner', now: appliedAt })).toThrow(
      DebundleOperationError,
    )

    // Undo right on the exact 7-day boundary succeeds and restores original catalog verbatim.
    const undone = undoDebundle(applied.catalog, applied.receipt, {
      now: appliedAt + UNDO_WINDOW_MS,
      actorId: 'user-owner',
      actorRole: 'owner',
    })
    expect(undone.ok).toBe(true)
    if (!undone.ok) throw new Error('expected ok')
    expect(undone.receipt.status).toBe('undone')
    expect(undone.receipt.undoAudit?.overridden).toBe(false)
    expect(undone.removedChildIds).toEqual(applied.receipt.childIds)
    expect(undone.restoredParent).toEqual(baseCatalog[0])
    expect(undone.catalog).toEqual(baseCatalog)
  })

  it('planted fault: refuses expired (>7d) undo, double undo, and mutated/active child without owner override', () => {
    const appliedAt = Date.UTC(2027, 0, 1, 9, 0, 0)
    const preview = planDebundlePreview(baseCatalog[0]!, { existingCatalog: baseCatalog })
    const applied = applyDebundle(baseCatalog, preview, { appliedBy: 'user-staff', now: appliedAt })

    // Fault 1: 1 millisecond past 7-day window -> UNDO_WINDOW_EXPIRED (even with owner override!).
    const expired = undoDebundle(applied.catalog, applied.receipt, {
      now: appliedAt + UNDO_WINDOW_MS + 1,
      actorId: 'user-owner',
      actorRole: 'owner',
      override: { reason: 'Owner trying to bypass expired 7-day window' },
    })
    expect(expired.ok).toBe(false)
    if (expired.ok) throw new Error('expected refusal')
    expect(expired.code).toBe('UNDO_WINDOW_EXPIRED')

    // Fault 2: External post-split sales/stock/ledger activity -> CHILD_HAS_ACTIVITY.
    const withSales = undoDebundle(applied.catalog, applied.receipt, {
      now: appliedAt + 3_600_000,
      actorId: 'user-owner',
      actorRole: 'owner',
      childActivity: [{ childId: 'sku-parent__v2', salesCount: 2, ledgerRefs: 1 }],
    })
    expect(withSales.ok).toBe(false)
    if (withSales.ok) throw new Error('expected refusal')
    expect(withSales.code).toBe('CHILD_HAS_ACTIVITY')
    expect(withSales.blockedChildIds).toEqual(['sku-parent__v2'])

    // Fault 3: Silent catalog mutation on child (price/stock edited after split) -> CHILD_HAS_ACTIVITY.
    const mutatedCatalog = applied.catalog.map((sku) =>
      sku.id === 'sku-parent__v1' ? { ...sku, stock: 4, updatedAt: appliedAt + 500 } : sku,
    )
    const mutatedRefusal = undoDebundle(mutatedCatalog, applied.receipt, {
      now: appliedAt + 3_600_000,
      actorId: 'user-owner',
      actorRole: 'owner',
    })
    expect(mutatedRefusal.ok).toBe(false)
    if (mutatedRefusal.ok) throw new Error('expected refusal')
    expect(mutatedRefusal.code).toBe('CHILD_HAS_ACTIVITY')
    expect(mutatedRefusal.blockedChildIds).toEqual(['sku-parent__v1'])

    // Fault 4: Non-owner override attempt -> OWNER_REQUIRED_FOR_OVERRIDE.
    const staffOverride = undoDebundle(mutatedCatalog, applied.receipt, {
      now: appliedAt + 3_600_000,
      actorId: 'user-staff',
      actorRole: 'staff',
      override: { reason: 'Staff attempting unauthorized override' },
    })
    expect(staffOverride.ok).toBe(false)
    if (staffOverride.ok) throw new Error('expected refusal')
    expect(staffOverride.code).toBe('OWNER_REQUIRED_FOR_OVERRIDE')

    // Fault 5: Owner override with blank/short reason -> INVALID_OVERRIDE_REASON.
    const shortReason = undoDebundle(mutatedCatalog, applied.receipt, {
      now: appliedAt + 3_600_000,
      actorId: 'user-owner',
      actorRole: 'owner',
      override: { reason: 'oops' },
    })
    expect(shortReason.ok).toBe(false)
    if (shortReason.ok) throw new Error('expected refusal')
    expect(shortReason.code).toBe('INVALID_OVERRIDE_REASON')

    // Audited owner override with valid reason succeeds and records full audit trail.
    const overriddenUndo = undoDebundle(mutatedCatalog, applied.receipt, {
      now: appliedAt + 3_600_000,
      actorId: 'user-owner',
      actorRole: 'owner',
      override: { reason: 'Reversing test stock entry after accounting reconciliation' },
    })
    expect(overriddenUndo.ok).toBe(true)
    if (!overriddenUndo.ok) throw new Error('expected ok')
    expect(overriddenUndo.receipt.undoAudit).toEqual({
      undoneAt: appliedAt + 3_600_000,
      undoneBy: 'user-owner',
      overridden: true,
      overrideReason: 'Reversing test stock entry after accounting reconciliation',
      overriddenChildIds: ['sku-parent__v1'],
    })

    // Fault 6: Double undo on already-undone receipt -> ALREADY_UNDONE.
    const doubleUndo = undoDebundle(overriddenUndo.catalog, overriddenUndo.receipt, {
      now: appliedAt + 3_600_500,
      actorId: 'user-owner',
      actorRole: 'owner',
    })
    expect(doubleUndo.ok).toBe(false)
    if (doubleUndo.ok) throw new Error('expected refusal')
    expect(doubleUndo.code).toBe('ALREADY_UNDONE')

    // Fault 7: Replaying original pre-undo receipt copy when receiptId is tracked -> ALREADY_UNDONE.
    const replayUndo = undoDebundle(overriddenUndo.catalog, applied.receipt, {
      now: appliedAt + 3_600_500,
      actorId: 'user-owner',
      actorRole: 'owner',
      undoneReceiptIds: new Set([applied.receipt.receiptId]),
    })
    expect(replayUndo.ok).toBe(false)
    if (replayUndo.ok) throw new Error('expected refusal')
    expect(replayUndo.code).toBe('ALREADY_UNDONE')
  })
})
