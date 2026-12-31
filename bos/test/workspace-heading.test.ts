// The heading of a sheet somebody brings: under titles, banners and lines about the report, and only shown, never written, before a yes.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bring, cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { headOf, study } from '../workspace/src/sheets-in/study.ts'

const box = () => new Box(memorySource(), bare({ name: 'Shop', currency: 'EUR' }))
const HEAD = ['Day', 'Item', 'Pieces', 'Paid'], DATA = [['03/01/2027', 'Mug', '2', '18.00'], ['04/01/2027', 'Bowl', '1', '24.50'], ['05/01/2027', 'Plate', '6', '66.00']]
const read = (cells: string[][], head?: number) => study(box(), { name: 's', cells }, head)!, names = (cells: string[][], head?: number) => read(cells, head).columns.map((one) => one.name)

describe('where the names stand', () => {
  it('is the first line of a plain sheet', () => { const found = read([HEAD, ...DATA]); expect(found).toMatchObject({ head: 0, above: 0 }); expect(found.lines).toHaveLength(3); expect(found.columns.map((one) => one.type)).toEqual(['text', 'text', 'number', 'number']) })
  it('is found under titles, a banner over some columns and empty lines', () => {
    const cells = [['Sales of the spring'], ['', '', '', ''], ['Written by the till', '', '', 'Page 1'], ['', '', 'Sold', ''], HEAD, ...DATA], found = read(cells); expect(found).toMatchObject({ head: 3, above: 3 }); expect(names(cells)).toEqual(HEAD); expect(found.lines[0]).toEqual(DATA[0])
  })
  it('passes over a banner that says as much as the names do, and one a reader wrote into each of its cells', () => {
    expect(names([['When', 'What', 'How many', 'How much'], HEAD, ...DATA])).toEqual(HEAD); expect(names([['Spring', 'Spring', 'Spring', 'Spring'], HEAD, ...DATA])).toEqual(HEAD)
  })
  it('passes over lines about the report that hold an amount or a day themselves', () => {
    const about = [['Shop', 'Harbour street'], ['From', '01/01/2027'], ['Until', '31/01/2027'], ['Paid in all', '108.50'], ['Till', 'Two']]; expect(names([...about, HEAD, ...DATA])).toEqual(HEAD); expect(read([...about, HEAD, ...DATA]).above).toBe(5)
  })
  it('is looked for among the first thirty lines and no further', () => {
    const notes = (n: number) => Array.from({ length: n }, (_, k) => [`Note ${k + 1}`]); expect(read([...notes(29), HEAD, ...DATA]).head).toBe(29); expect(headOf([...notes(30), HEAD, ...DATA])).toBeUndefined()
  })
  it('is right where the first line under it lacks its day', () => expect(read([['Sales'], HEAD, ['', 'Mug', '2', ''], ...DATA])).toMatchObject({ head: 1 }))
  it('has none where the lines begin at once, also when one of them lacks its day', () => {
    expect(read(DATA)).toMatchObject({ head: -1, above: 0 }); const found = read([DATA[0]!, DATA[1]!, ['', 'Cup', '', 'later'], DATA[2]!]); expect(found.head).toBe(-1); expect(found.lines).toHaveLength(4)
  })
  it('goes by the width where no column holds a day or an amount', () => expect(read([['Our crew'], ['Name', 'Place', 'Knows'], ['Ann', 'Quay', 'Knots'], ['Ben', 'Mill', 'Flour']])).toMatchObject({ head: 1, above: 1 }))
  it('is what somebody says it is, and none when they say so', () => {
    const cells = [['When', 'What', 'How many', 'How much'], HEAD, ...DATA]; expect(names(cells, 0)).toEqual(['When', 'What', 'How many', 'How much']); expect(read(cells, 0).lines).toHaveLength(4)
    expect(read(cells, -1)).toMatchObject({ head: -1, above: 0 }); expect(read(cells, -1).lines).toHaveLength(5); expect(read(cells, 99).head).toBe(1)
  })
})

describe('the cells of a file that begins with a title', () => {
  const body = 'Item;Paid;On\nMug;1,50;03/01/2027\nBowl;24,00;04/01/2027\nPlate;6,10;05/01/2027'
  it('are parted by the mark of the lines, not of the title', () => { for (const title of ['Sales', 'Sales, spring', 'Sales, spring, by day']) { const cells = cellsOf(`${title}\n\n${body}`); expect(cells[1]).toEqual(['Item', 'Paid', 'On']); expect(cells[2]).toEqual(['Mug', '1,50', '03/01/2027']) } })
  it('are read as before without one', () => { expect(cellsOf(body)[1]).toEqual(['Mug', '1,50', '03/01/2027']); expect(cellsOf('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]); expect(cellsOf('a\tb;c\n1\t2')).toEqual([['a', 'b;c'], ['1', '2']]); expect(cellsOf('one line, no more')).toEqual([['one line', 'no more']]); expect(cellsOf('Name,Notes\nMug,"a;b"\nBowl,c;d\nCup,e;f')[2]).toEqual(['Bowl', 'c;d']); expect(cellsOf('Name,n\nP1,2\nP2,3')).toEqual([['Name', 'n'], ['P1', '2'], ['P2', '3']]) })
  it('come into a table with the right names and no line of the title', () => { const here = box(), table = bring(here, 'Sales', `Sales, spring\n${body}`)!; expect(table.fields.map((one) => one.name)).toEqual(['Item', 'Paid', 'On']); expect(here.all('row').filter((one) => one.table === table.id)).toHaveLength(3) })
})
