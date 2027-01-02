import { describe, expect, it } from 'vitest'
import { detectBundleSuspects, inspectBundleSuspect, type CatalogCandidate } from './bundle-suspects.ts'

describe('bundled-SKU suspect detector', () => {
  it('flags multi-pack, combo, kit, 2x, Vietnamese lốc/thùng/tặng kèm, and compound A + B SKUs', () => {
    const catalog: CatalogCandidate[] = [
      { id: '1', name: 'Ceramic Mug (6-Pack)', code: 'CM-6PK' },
      { id: '2', name: '2x Cold Brew Concentrate 500ml', code: 'CB-2X' },
      { id: '3', name: 'Combo Pour-Over Kettle + Hand Grinder', code: 'CMB-01' },
      { id: '4', name: 'Barista Starter Kit', code: 'KIT-01' },
      { id: '5', name: 'Thùng 24 Lon Nước Khoáng 330ml', code: 'NK-24' },
      { id: '6', name: 'Sữa Rửa Mặt 150ml Tặng Kèm Bông Tẩy Trang', code: 'SRM-GIFT' },
      { id: '7', name: 'Cotton Tee S / M / L', code: 'TEE-MIX' },
      // Clean single units that must NOT be flagged:
      { id: '8', name: 'Stainless Travel Tumbler 450ml', code: 'TT-450' },
      { id: '9', name: 'Oak Cutting Board 20x30cm', code: 'OCB-2030' },
      { id: '10', name: 'Espresso Machine X200', code: 'EM-X200' },
      // Already modelled as a BOM/set:
      { id: '11', name: 'Tea Gift Set (Bundle)', code: 'TGS-01', isSet: true },
    ]

    const suspects = detectBundleSuspects(catalog)
    const ids = suspects.map((s) => s.id)

    expect(ids).toContain('1')
    expect(ids).toContain('2')
    expect(ids).toContain('3')
    expect(ids).toContain('4')
    expect(ids).toContain('5')
    expect(ids).toContain('6')
    expect(ids).toContain('7')

    // Clean unit SKUs and already-modelled sets are not flagged.
    expect(ids).not.toContain('8')
    expect(ids).not.toContain('9')
    expect(ids).not.toContain('10')
    expect(ids).not.toContain('11')
  })

  it('returns actionable pack count, cleaned base name, and component split suggestions', () => {
    const multipack = inspectBundleSuspect({ id: 'mp', name: 'Ceramic Mug (6-Pack)', code: 'CM-6' })
    expect(multipack).not.toBeNull()
    expect(multipack?.suggestedKind).toBe('multipack')
    expect(multipack?.splitSuggestion.strategy).toBe('extract_unit_and_pack_recipe')
    expect(multipack?.splitSuggestion.packCount).toBe(6)
    expect(multipack?.splitSuggestion.proposedBaseName).toBe('Ceramic Mug')

    const combo = inspectBundleSuspect({ id: 'cb', name: 'Combo Pour-Over Kettle + Hand Grinder', code: 'CB-1' })
    expect(combo).not.toBeNull()
    expect(combo?.suggestedKind).toBe('combo_kit')
    expect(combo?.band).toBe('high')
    expect(combo?.confidence).toBeGreaterThanOrEqual(0.8)
    expect(combo?.splitSuggestion.strategy).toBe('split_into_components_and_set')
    expect(combo?.splitSuggestion.proposedComponents).toEqual(['Pour-Over Kettle', 'Hand Grinder'])
  })

  it('detects bundle clues in product descriptions only when multiple independent cues agree', () => {
    const onlyMention = inspectBundleSuspect({
      id: 'd1',
      name: 'Single Espresso Cup',
      words: 'Pairs nicely with our bundle range.',
    })
    expect(onlyMention).toBeNull()

    const hiddenPack = inspectBundleSuspect({
      id: 'd2',
      name: 'Matcha Sachets',
      words: 'Value pack containing box of 12 sealed sachets.',
    })
    expect(hiddenPack).not.toBeNull()
    expect(hiddenPack?.splitSuggestion.packCount).toBe(12)
  })
})
