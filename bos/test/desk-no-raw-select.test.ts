// origin: siso build. A picker over a list that grows (products, suppliers, customers, brands, accounts, staff) is
// PickOne from @siso-blocks/bos/desk: a type-to-search box over six choices. Everything else is Select from @siso-blocks/bos/ui: the same
// <option>s and the same onChange as the browser's, but what drops down is ours (rows with a face or a line of help, a sheet on a phone).
// This wall locks every workspace file that still holds a raw <select> so no new raw <select> can slip in:
//   - ALLOWED: short fixed closed lists (with a reason)
//   - PENDING: existing raw selects still to become Select or PickOne (count may only shrink; stale entries fail)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const WORKSPACE_SRC = fileURLToPath(new URL('../workspace/src', import.meta.url))

/** Short closed fixed lists where a native <select> is intentional: file -> [maxCount, reason]. */
const ALLOWED: Record<string, [number, string]> = {
  'goods/sets.tsx': [1, 'several at once: a list that stays open, nothing drops down'],
  'shop-brand/parts/outfit.tsx': [1, 'a public shop page: it carries none of the desk kit, so it stays light'],
  'shop/ui/gift.tsx': [1, 'a public shop page, as above'],
  'shop/ui/product-page/sections/back.tsx': [1, 'a public shop page, as above'],
}

/** Existing raw selects in workspace screens not yet moved to Select or PickOne (ratchet: only shrinks). */
const PENDING: Record<string, number> = {
}

function* tsxFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'test' || name === 'tests' || name === 'unit-notes') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) yield* tsxFiles(full)
    else if (name.endsWith('.tsx')) yield full
  }
}

export function countRawSelects(src: string): number {
  return (src.match(/<select\b/g) ?? []).length
}

describe('no raw <select> over a growing list', () => {
  const found = new Map<string, number>()
  for (const file of tsxFiles(WORKSPACE_SRC)) {
    const rel = relative(WORKSPACE_SRC, file).split(sep).join('/')
    const n = countRawSelects(readFileSync(file, 'utf8'))
    if (n) found.set(rel, n)
  }

  it('no workspace file adds a new raw <select> beyond ALLOWED / PENDING', () => {
    const over = [...found]
      .filter(([file, n]) => n > (ALLOWED[file]?.[0] ?? PENDING[file] ?? 0))
      .map(([file, n]) => `${file}: ${n} raw <select>, allowed ${ALLOWED[file]?.[0] ?? PENDING[file] ?? 0} — write <Select> from @siso-blocks/bos/ui (same options, same onChange), or PickOne for a list that grows`)
    expect(over).toEqual([])
  })

  it('ALLOWED and PENDING stay tight: upgraded files drop off and reduced counts must ratchet down', () => {
    const overlap = Object.keys(ALLOWED).filter((f) => f in PENDING)
    expect(overlap).toEqual([])

    const staleAllowed = Object.entries(ALLOWED)
      .filter(([f, [n]]) => (found.get(f) ?? 0) < n)
      .map(([f, [n]]) => `${f}: ALLOWED ${n}, found ${found.get(f) ?? 0}`)
    expect(staleAllowed).toEqual([])

    const stalePending = Object.entries(PENDING)
      .filter(([f, n]) => (found.get(f) ?? 0) < n)
      .map(([f, n]) => `${f}: PENDING ${n}, found ${found.get(f) ?? 0}`)
    expect(stalePending).toEqual([])
  })

  it('every ALLOWED entry gives a clear reason', () => {
    expect(Object.entries(ALLOWED).filter(([, [, why]]) => why.length < 8)).toEqual([])
  })

  it('catches a planted raw <select> while allowing PickOne', () => {
    expect(countRawSelects('<label><select value={x}><option>A</option></select></label>')).toBe(1)
    expect(countRawSelects('<PickOne label="Product" options={items} value={x} onChange={setX} />')).toBe(0)
    expect(countRawSelects('<Select value={x}><option>A</option></Select>')).toBe(0)
  })
})

/** Browser date and month fields that stand on purpose: file -> [maxCount, reason]. */
const DATES: Record<string, [number, string]> = {
  'accounts/detail.tsx': [1, 'a month, not a day: the kit has no month box yet'],
  'bank/rec-odds.tsx': [1, 'a month, as above'],
}
export function countRawDates(src: string): number {
  return (src.match(/<(?:input|Input)\b[^>]*?\btype=(?:"|'|\{[^}]*')(?:date|time|month|week|datetime-local)\b/g) ?? []).length
}

describe('no browser date field on a desk page', () => {
  it('a day is DateBox, an hour TimeBox, both together WhenBox', () => {
    const found = [...tsxFiles(WORKSPACE_SRC)].map((file) => [relative(WORKSPACE_SRC, file).split(sep).join('/'), countRawDates(readFileSync(file, 'utf8'))] as const)
    // Public shop pages carry none of the desk kit, so they stay light.
    expect(found.filter(([file, n]) => !file.startsWith('shop/') && n !== (DATES[file]?.[0] ?? 0))).toEqual([])
  })

  it('catches a planted one, also behind a question', () => {
    expect(countRawDates('<input type="date" value={x} />')).toBe(1)
    expect(countRawDates("<Input {...shared} type={one.type === 'date' ? 'date' : 'text'} />")).toBe(1)
    expect(countRawDates('<DateBox value={x} /><Input type="text" />')).toBe(0)
  })

  it("a table's own sort on a phone is ours too", () => {
    expect(countRawSelects(readFileSync(fileURLToPath(new URL('../../ui/src/data-table/data-table.tsx', import.meta.url)), 'utf8'))).toBe(0)
  })
})
