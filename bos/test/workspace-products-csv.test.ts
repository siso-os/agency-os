import { expect, it } from 'vitest'
import { asCsv } from '../workspace/src/goods/file.ts'
import { tableFile } from '../workspace/src/bespoke/board.ts'
import { sheetOf } from '../workspace/src/bank/rec-use.ts'
import { feedCsv } from '../workspace/src/goods-stalls/stalls.ts'

it('exports formula-like product text as text while retaining signed numbers', () => {
  expect(asCsv([['=1+2', '+item', '-text', '@item', '-42', 'a;b']])).toBe(`'=1+2,'+item,'-text,'@item,-42,"a;b"`)
  expect(tableFile([['=1+2', '-1+2', '-42']])).toBe(`\ufeff'=1+2,'-1+2,-42\r\n`)
  expect(sheetOf(['H'], [['=1+2', '-1+2', '-42']])).toBe(`\ufeff"H"\r\n"'=1+2","'-1+2","-42"`)
  expect(feedCsv([{ id: 'a', code: '-1+2', name: '-42', brand: '', group: '', cents: 100, currency: 'GBP', n: 1 }], 2).split('\r\n')[1]).toBe(`a,'-1+2,-42,,,1,GBP,1,`)
})
