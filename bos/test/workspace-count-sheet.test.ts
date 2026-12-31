// A count filled in on a sheet and read back: the heading by its words, whole pieces only, and what is not on this count shown and left out.
import { describe, expect, it } from 'vitest'
import { applyCounts, countIn, countSheets, readCount } from '../workspace/src/store/count-sheet.ts'

const THINGS = [['lamp', 'LMP-1'], ['chair', 'CHR-1'], ['vase', 'VAS-1'], ['bowl', 'BWL-1'], ['tray', 'TRY-1']].map(([id, code]) => ({ id: id!, name: id!.toUpperCase(), codes: [code!, `893${id!.length}00${code!.charCodeAt(0)}`] })), ALL = new Set(THINGS.map((one) => one.id))
const read = (cells: string[][], on = ALL, exact = false) => readCount([{ name: 'a', cells, exact }], THINGS, on)

describe('a filled count sheet', () => {
  it('has its heading wherever the code stands, and its columns in any order', () => {
    expect(read([['Count of March'], ['', 'signed: L.'], ['Counted', 'Product', 'Code'], ['4', 'Lamp', 'lmp-1'], ['0', 'Chair', 'CHR-1']])).toMatchObject({ hits: [{ id: 'lamp', n: 4, line: 4 }, { id: 'chair', n: 0 }], wrong: [], off: [], twice: [], blank: 0 })
    expect(read([['Mã hàng', 'Tên', 'Số đếm'], ['VAS-1', 'Bình', '12']])?.hits).toMatchObject([{ id: 'vase', n: 12 }])
  })
  it('without both headings nothing is read', () => { expect(read([['Code', 'Product'], ['LMP-1', '4']])).toBeUndefined(); expect(read([['Product', 'Counted'], ['Lamp', '4']])).toBeUndefined() })
  it('refuses halves, minus, words and codes of nobody, each with why', () => {
    expect(read([['Code', 'Counted'], ['LMP-1', '2,5'], ['CHR-1', '-3'], ['VAS-1', 'four'], ['XXX', '4'], ['', '7'], ['BWL-1', '6']])).toMatchObject({ hits: [{ id: 'bowl', n: 6 }], wrong: [{ code: 'LMP-1', why: 'half' }, { code: 'CHR-1', why: 'minus' }, { code: 'VAS-1', why: 'number' }, { code: 'XXX', why: 'nobody' }, { line: 6, why: 'nocode' }] })
  })
  it('leaves an empty one as it is, and takes none that was counted twice', () => {
    expect(read([['Code', 'Counted'], ['LMP-1', ''], ['CHR-1', '3'], ['chr-1', '4'], ['TRY-1', '5']])).toMatchObject({ blank: 1, hits: [{ id: 'tray', n: 5 }], twice: [{ code: 'CHR-1', lines: [3, 4] }] })
  })
  it('shows what is not on this count and does not count it', () => { expect(read([['Code', 'Counted'], ['LMP-1', '1'], ['CHR-1', '2']], new Set(['lamp']))).toMatchObject({ hits: [{ id: 'lamp', n: 1 }], off: [{ id: 'chair', n: 2 }] }) })
  it.each([['12', 12], ['12.0', 12], ['1,250', 1250], ['1.250', 1250], [' 7 ', 7], ['0', 0], ['', undefined], ['-', undefined], ['1.5', 'half'], ['0,25', 'half'], ['-1', 'minus'], ['(3)', 'minus'], ['12 pcs', 'number'], ['99999999', 99999999], ['2147483647', 2147483647], ['2147483648', 'number']] as const)('reads %s as %s', (cell, says) => expect(countIn(cell)).toBe(says))
  it('takes a dot in a figure of Excel for a point', () => { expect(countIn('1.125', true)).toBe('half'); expect(countIn('3.0', true)).toBe(3) })
})

it('finds row 30, treats an invalid repeated count as a duplicate and preserves a blank', () => {
  const rows = [['SKU', 'Counted Qty'], ['LMP-1', '5'], ['CHR-1', '4'], ['chr-1', '-6'], ['VAS-1', ''], ['unknown', '1']]
  const before = [{ row: 'lamp', n: 0 }, { row: 'chair', n: 8 }, { row: 'vase', n: 3 }]
  const file = read([...Array(29).fill([]), ...rows])!
  expect(file).toMatchObject({ hits: [{ id: 'lamp', n: 5 }], blank: 1, twice: [{ code: 'CHR-1', lines: [32, 33] }], wrong: [{ why: 'minus' }, { why: 'nobody' }] })
  expect(applyCounts(before, file.hits, hit => ({ row: hit.id, n: hit.n })).map(one => one.n)).toEqual([5, 8, 3])
  expect(before.map(one => one.n)).toEqual([0, 8, 3])
  expect(read([...Array(30).fill([]), ...rows])).toBeUndefined()
})

it.each(['xls', 'xlsx', 'csv'] as const)('reads a real %s count', async bookType => {
  const { utils, write } = await import('xlsx')
  const book = utils.book_new()
  utils.book_append_sheet(book, utils.aoa_to_sheet([['SKU', 'Counted Qty'], ['LMP-1', 5], ['CHR-1', 4], ['CHR-1', 6], ['VAS-1', ''], ['UNKNOWN', 1]]), 'Count')
  const file = new File([write(book, { type: 'array', bookType })], 'count.' + bookType)
  expect(readCount(await countSheets(file), THINGS, ALL)).toMatchObject({ hits: [{ id: 'lamp', n: 5 }], blank: 1, twice: [{ code: 'CHR-1', lines: [3, 4] }], wrong: [{ why: 'nobody' }] })
})
