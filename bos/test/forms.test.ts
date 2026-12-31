// @vitest-environment jsdom
// Tests for bos/src/forms: pure engines and interactive behavior covering every fixed/built row in ideas/work/forms.jsonl.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import {
  AddressField,
  CommandSearch,
  CustomFields,
  FormSteps,
  Rating,
  SignaturePad,
  TagInput,
  TimePicker,
  TreeView,
  addTag,
  autoMap,
  buildTree,
  checkSheetLimits,
  checkState,
  coerceCell,
  colourContrast as contrastRatio,
  safeCsvCell as csvCell,
  decodeSheetBytes,
  dueBy,
  errorReport,
  filterAllowedEntries,
  findTourTarget,
  formatSlotInZone,
  hasDigit,
  isAddressComplete,
  isFormulaLike,
  isTypingTarget,
  isUnsafeNumericId,
  missingAddressFields,
  monthEnd,
  parseDate,
  parseDelimitedCapped,
  parseLegacyAddress,
  parseNumber,
  planImport,
  previewTypeChange,
  reconcileCsv,
  reloadOnceOnChunkError,
  sanitizeRichHtml,
  searchTree,
  shouldAutoReload,
  shouldQueryRecords,
  signatureToSvg,
  stepTime,
  toCsv,
  toggleSelection,
  twoPassPlan,
  validateEnumTargets,
  type ImportFieldSpec,
} from '../src/forms/index.ts'

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  setLocale('en')
})

const mounted: Array<{ root: Root; el: HTMLElement }> = []
function render(node: React.ReactElement): HTMLElement {
  const el = document.createElement('div')
  document.body.append(el)
  let root!: Root
  act(() => { root = createRoot(el); root.render(node) })
  mounted.push({ root, el })
  return el
}
afterEach(() => {
  while (mounted.length) {
    const m = mounted.pop()!
    act(() => m.root.unmount())
    m.el.remove()
  }
})

describe('csv writer (rows 18, 29, 353, 465)', () => {
  it('neutralises formula injection on text cells while keeping plain numbers and bigints raw', () => {
    expect(isFormulaLike('=SUM(A1)')).toBe(true)
    expect(isFormulaLike('+1+1')).toBe(true)
    expect(isFormulaLike('@cmd')).toBe(true)
    expect(isFormulaLike('\t=1')).toBe(true)
    expect(isFormulaLike('\r=1')).toBe(true)
    expect(isFormulaLike('-42')).toBe(false)
    expect(isFormulaLike('+3.5')).toBe(false)
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell(-42)).toBe('-42')
    expect(csvCell(9007199254740993123n)).toBe('9007199254740993123')
    expect(csvCell('+1+1')).toBe("'+1+1")
    expect(csvCell('-42')).toBe('-42')
  })

  it('writes UTF-8 BOM, CRLF line ends, trailing CRLF, and doubles quotes', () => {
    const out = toCsv(['Customer', 'Note', 'Total'], [
      ['Harbour, Bakery', 'said "fresh"\nnow', 120000],
      ['Maya', '=SUM(A1:A2)', -5000],
    ])
    expect(out.startsWith('\uFEFF')).toBe(true)
    expect(out.endsWith('\r\n')).toBe(true)
    expect(out).toBe(
      '\uFEFFCustomer,Note,Total\r\n'
      + '"Harbour, Bakery","said ""fresh""\nnow",120000\r\n'
      + "Maya,'=SUM(A1:A2),-5000\r\n",
    )
  })

  it('reconciles row count and sum and computes monthEnd/dueBy', () => {
    expect(reconcileCsv(1001, 500_000, 1001, 500_000).ok).toBe(true)
    expect(reconcileCsv(1000, 499_000, 1001, 500_000)).toMatchObject({ ok: false, rowDiff: -1, sumDiff: -1000 })
    expect(monthEnd('2028-02')).toBe('2028-02-29')
    expect(dueBy('2026-12')).toBe('2027-01-31')
  })
})

describe('import-engine (rows 260, 302, 303, 305, 343, 368, 456)', () => {
  const FIELDS: ImportFieldSpec[] = [
    { key: 'sku', label: 'SKU', type: 'id', required: true, unique: true, aliases: ['ma'] },
    { key: 'name', label: 'Name', required: true, aliases: ['ten'] },
    { key: 'price', label: 'Price', type: 'money', min: 0 },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'status', label: 'Status', type: 'enum', options: [{ value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }] },
  ]

  it('rejects oversized sheet dimensions and byte caps fast', () => {
    expect(checkSheetLimits({ rows: 1_048_576, cols: 16_384 })).toMatchObject({ ok: false, code: 'tooManyRows' })
    expect(checkSheetLimits({ cols: 500 }, { maxCols: 128 })).toMatchObject({ ok: false, code: 'tooManyCols' })
    const res = parseDelimitedCapped('a,b\n1,2\n3,4\n', { limits: { maxRows: 2 } })
    expect(res).toMatchObject({ ok: false, code: 'tooManyRows' })
  })

  it('handles UTF-8 BOM, quoted newlines, VI/EN numbers, and Excel serial dates only in date columns', () => {
    const csv = '\uFEFFSKU,Name,Price,Date\r\nHB-1,"Loaf,\nfresh","1.250,50",46331\r\n'
    const parsed = parseDelimitedCapped(csv)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.rows[1]).toEqual(['HB-1', 'Loaf,\nfresh', '1.250,50', '46331'])
    expect(parseNumber('1.250,50')).toBe(1250.5)
    expect(parseNumber('1,250.50')).toBe(1250.5)
    expect(parseDate('46331')).toBe('2026-11-05')
    expect(parseDate('30/02/2026')).toBeNull()
    // Bare number in a money column stays a number, never converted as an Excel date!
    expect(coerceCell('46331', { key: 'p', label: 'Price', type: 'money' })).toEqual({ ok: true, value: 46331 })
  })

  it('decodes UTF-16 BOM bytes cleanly', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0x2c, 0x00, 0x62, 0x00])
    expect(decodeSheetBytes(bytes)).toBe('\uFEFFa,b'.replace('\uFEFF', ''))
  })

  it('keeps long IDs as text and refuses scientific-notation IDs', () => {
    expect(isUnsafeNumericId('1.23E+15')).toBe(true)
    expect(isUnsafeNumericId('9007199254740999')).toBe(true)
    expect(isUnsafeNumericId('123456')).toBe(false)
    const coerced = coerceCell('1.23E+15', { key: 'id', label: 'Ad ID', type: 'id' })
    expect(coerced).toEqual({ ok: false, code: 'unsafeId' })
    const plan = planImport([['1.23E+15', 'Row', '100', '2026-12-23', 'active']], autoMap(['SKU', 'Name', 'Price', 'Date', 'Status'], FIELDS), FIELDS, { rejectLargeNumericIds: true })
    expect(plan.canCommitAll).toBe(false)
    expect(plan.rows[0]?.errors[0]?.code).toBe('unsafeId')
  })

  it('validates status targets against allowed live values and preserves human-approved fields on re-import', () => {
    expect(validateEnumTargets({ ok: 'active', bad: 'ghost' }, new Set(['active', 'paused']))).toEqual({
      ok: false,
      invalid: [{ source: 'bad', target: 'ghost' }],
    })
    const existing = new Map([['HB-1', { sku: 'HB-1', name: 'Approved name', price: 95000, date: '2026-12-01', status: 'active' }]])
    const mapping = autoMap(['SKU', 'Name', 'Price', 'Date', 'Status'], FIELDS)
    const plan = planImport(
      [['HB-1', 'Raw incoming', '12000', '2026-12-23', 'active']],
      mapping,
      FIELDS,
      { keyField: 'sku', existingRecords: existing, approvedKeys: new Set(['HB-1']) },
    )
    expect(plan.rows[0]?.values.name).toBe('Approved name')
    expect(plan.rows[0]?.warnings.some((w) => w.field === 'name' && w.code === 'keptApproved')).toBe(true)
    expect(errorReport(plan).startsWith('\uFEFF')).toBe(true)
  })

  it('replays out-of-order rows in a second pass', () => {
    const stock = new Set<string>()
    const res = twoPassPlan(
      [{ kind: 'sale', sku: 'A' }, { kind: 'receipt', sku: 'A' }, { kind: 'sale', sku: 'MISSING' }],
      (row) => {
        if (row.kind === 'receipt') { stock.add(row.sku); return { ok: true } }
        return stock.has(row.sku) ? { ok: true } : { ok: false, defer: true, reason: 'no stock' }
      },
    )
    expect(res.replayed).toEqual([{ kind: 'sale', sku: 'A' }])
    expect(res.failed.map((f) => f.item.sku)).toEqual(['MISSING'])
  })
})

describe('tree-engine and TreeView (row 488)', () => {
  it('promotes orphans, self-loops, and multi-node cycles to roots without losing nodes', () => {
    const tree = buildTree([
      { id: 'a', parentId: 'b', label: 'Cycle A' },
      { id: 'b', parentId: 'a', label: 'Cycle B' },
      { id: 'c', parentId: 'c', label: 'Self' },
      { id: 'd', parentId: 'ghost', label: 'Orphan' },
      { id: 'e', parentId: 'a', label: 'Child' },
    ])
    expect(tree.byId.size).toBe(5)
    expect(tree.roots).toContain('c')
    expect(tree.roots).toContain('d')
    expect(tree.roots.some((r) => r === 'a' || r === 'b')).toBe(true)
    expect(searchTree(tree, 'cycle a')?.hits.has('a')).toBe(true)
    const next = toggleSelection(tree, new Set(), 'e')
    expect(checkState(tree, next, 'e')).toBe('on')
  })

  it('navigates visible rows with ArrowRight, ArrowDown, ArrowLeft', () => {
    const el = render(h(TreeView, {
      items: [
        { id: 'root', label: 'Bakery' },
        { id: 'child', parentId: 'root', label: 'Sourdough' },
      ],
      defaultExpanded: [],
    }))
    const rootItem = el.querySelector('[role="treeitem"]') as HTMLElement
    act(() => { rootItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(el.querySelectorAll('[role="treeitem"]').length).toBe(2)
    act(() => { rootItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) })
    expect(document.activeElement?.textContent).toContain('Sourdough')
    act(() => { rootItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })) })
    expect(el.querySelectorAll('[role="treeitem"]').length).toBe(1)
  })
})

describe('custom-fields (row 48)', () => {
  it('previews clean conversions vs lost values and keeps money in whole minor units', () => {
    const preview = previewTypeChange(['maya@harbour.test', 'bad-email', '', 'owen@cedar.test'], 'email')
    expect(preview).toMatchObject({ total: 4, empty: 1, converted: 2, lost: 1, samplesLost: ['bad-email'] })
    const money = previewTypeChange(['12.50', 'not-money'], 'money', { minorScale: 100 })
    expect(money.values[0]).toBe(1250)
    expect(money.lost).toBe(1)
  })

  it('warns before applying a destructive type change', () => {
    const onTypeChange = vi.fn()
    const el = render(h(CustomFields, {
      fields: [{ id: 'c', label: 'Contact', type: 'text' }],
      valuesByField: { c: ['a@example.com', 'oops'] },
      onTypeChange,
    }))
    const select = el.querySelector('select') as HTMLSelectElement
    act(() => {
      select.value = 'email'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(onTypeChange).not.toHaveBeenCalled()
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('1')
  })
})

describe('address-field (row 316)', () => {
  it('assumes no country and blocks partial submits until required fields are filled', () => {
    expect(missingAddressFields({ country: '' })).toEqual(['country'])
    expect(isAddressComplete({ country: 'VN', street: '18 Nguyen Hue', province: 'Hà Nội' })).toBe(false)
    expect(isAddressComplete({ country: 'VN', street: '18 Nguyen Hue', province: 'Hà Nội', ward: 'Phường Láng Hạ' })).toBe(true)
    expect(parseLegacyAddress('18 Nguyen Hue, Phường Bến Nghé, TP. Hồ Chí Minh', 'VN')).toEqual({
      street: '18 Nguyen Hue',
      ward: 'Phường Bến Nghé',
      province: 'TP. Hồ Chí Minh',
    })
    const el = render(h(AddressField, { value: { country: 'VN', street: '18 Nguyen Hue' }, onChange: () => {} }))
    expect(el.textContent).toContain('Missing:')
  })
})

describe('time-picker, slot-picker, tag-input, signature-pad, rating, colour-picker, rich-text', () => {
  it('steps time safely across midnight and formats slots in any IANA zone (row 486)', () => {
    expect(stepTime('23:55', 'minute', 10)).toBe('00:05')
    expect(stepTime('00:00', 'hour', -1)).toBe('23:00')
    expect(formatSlotInZone('2026-12-23T03:00:00Z', 'Asia/Ho_Chi_Minh')).toBe('10:00')
    expect(formatSlotInZone('2026-12-23T03:00:00Z', 'UTC')).toBe('03:00')
    const onChange = vi.fn()
    const el = render(h(TimePicker, { value: '09:00', onChange }))
    const hourInput = el.querySelector('input') as HTMLInputElement
    act(() => { hourInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })) })
    expect(onChange).toHaveBeenCalledWith('10:00')
  })

  it('blocks duplicate tags and removes last tag on Backspace (row 487)', () => {
    expect(addTag(['VIP'], 'vip')).toMatchObject({ added: false, reason: 'duplicate' })
    const onChange = vi.fn()
    const el = render(h(TagInput, { value: ['VIP', 'Morning'], onChange }))
    const input = el.querySelector('input') as HTMLInputElement
    act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true })) })
    expect(onChange).toHaveBeenCalledWith(['VIP'])
  })

  it('exports valid SVG for strokes and stays empty without strokes (row 480)', () => {
    expect(signatureToSvg([])).toBe('')
    const svg = signatureToSvg([[{ x: 10, y: 20 }, { x: 40, y: 50 }]])
    expect(svg).toContain('<path d="M 10 20 L 40 50"')
    const el = render(h(SignaturePad, { strokes: [] }))
    expect(el.textContent).toContain('No signature yet')
  })

  it('supports keyboard rating, colour contrast ratio, and rich-text sanitization', () => {
    const onRate = vi.fn()
    const el = render(h(Rating, { value: 3, onChange: onRate }))
    const third = el.querySelectorAll('[role="radio"]')[2] as HTMLElement
    act(() => { third.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(onRate).toHaveBeenCalledWith(4)
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0)
    const clean = sanitizeRichHtml('<p>Hi</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://example.com">ok</a>')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('javascript:')
    expect(clean).toContain('https://example.com')
  })
})

describe('command-search, help-panel, form-steps, new-version (rows 268, 347, 363, 375)', () => {
  it('gates records by role and fires record lookup only when query contains a digit', () => {
    expect(hasDigit('bakery')).toBe(false)
    expect(hasDigit('INV-102')).toBe(true)
    const allowed = new Set(['invoices'])
    expect(shouldQueryRecords('bakery', allowed, ['invoices'])).toBe(false)
    expect(shouldQueryRecords('102', allowed, ['invoices'])).toBe(true)
    expect(shouldQueryRecords('102', new Set(), ['invoices'])).toBe(false)
    const entries = [
      { id: '1', kind: 'record' as const, label: 'INV-1', module: 'invoices' },
      { id: '2', kind: 'record' as const, label: 'PAY-1', module: 'payroll' },
    ]
    expect(filterAllowedEntries(entries, allowed).map((e) => e.id)).toEqual(['1'])
    const onSearchRecords = vi.fn()
    const el = render(h(CommandSearch, { entries, allowedModules: allowed, recordModules: ['invoices'], onSearchRecords }))
    expect(el.textContent).not.toContain('PAY-1')
  })

  it('finds CSS-hidden tour targets kept mounted in the DOM', () => {
    const target = document.createElement('button')
    target.id = 'folded-control'
    target.style.display = 'none'
    document.body.append(target)
    expect(findTourTarget('#folded-control')).toBe(target)
    target.remove()
  })

  it('reserves validation error slots in FormSteps so typing does not shift layout', () => {
    const el = render(h(FormSteps, {
      steps: [{ id: 's1', label: 'Info', fields: [{ key: 'name', label: 'Name', required: true }] }],
      values: { name: '' },
      onChange: () => {},
    }))
    expect(el.querySelector('.bos-fst-slot')).not.toBeNull()
  })

  it('reloads once on chunk error and blocks auto-reload while typing or dirty', () => {
    const mem = new Map<string, string>()
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    const reload = vi.fn()
    const err = new Error('Failed to fetch dynamically imported module: /app-old.js')
    expect(reloadOnceOnChunkError(err, { store, reload, version: '2.0' })).toEqual({ reloaded: true, reason: 'reloaded' })
    expect(reloadOnceOnChunkError(err, { store, reload, version: '2.0' })).toEqual({ reloaded: false, reason: 'alreadyAttempted' })
    expect(reload).toHaveBeenCalledTimes(1)
    expect(shouldAutoReload({ hasNewVersion: true, typing: true })).toBe(false)
    expect(shouldAutoReload({ hasNewVersion: true, dirty: true })).toBe(false)
    expect(shouldAutoReload({ hasNewVersion: true, typing: false, dirty: false })).toBe(true)
    const input = document.createElement('input')
    expect(isTypingTarget(input)).toBe(true)
  })
})
