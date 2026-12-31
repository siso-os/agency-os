// A sheet somebody opens may be small as a file and huge once it is open. It is refused in time, by what comes out and not by what it says of itself.
import { afterEach, expect, it } from 'vitest'
import { xlsxOf } from '../workspace/src/books/xlsx.ts'
import { zipOf } from '../workspace/src/print/zip.ts'
import { LIMITS, openSheets, readXlsx, TooBig } from '../workspace/src/sheets-in/xlsx.ts'

const usual = { ...LIMITS }, bytes = (text: string) => new TextEncoder().encode(text), none = () => []
afterEach(() => { Object.assign(LIMITS, usual) })
const book = (sheets: string[], words = '') => zipOf([
  { name: 'xl/workbook.xml', bytes: bytes(`<workbook><sheets>${sheets.map((_, n) => `<sheet name="S${n}" sheetId="${n + 1}" r:id="r${n}"/>`).join('')}</sheets></workbook>`) },
  { name: 'xl/_rels/workbook.xml.rels', bytes: bytes(`<Relationships>${sheets.map((_, n) => `<Relationship Id="r${n}" Target="s${n}.xml"/>`).join('')}</Relationships>`) },
  ...(words ? [{ name: 'xl/sharedStrings.xml', bytes: bytes(words) }] : []),
  ...sheets.map((text, n) => ({ name: `xl/s${n}.xml`, bytes: bytes(text) })),
], 0)
const row = (cells: string) => `<row>${cells}</row>`, cell = (at: string, value: string) => `<c r="${at}" t="str"><v>${value}</v></c>`

it('a sheet our own books wrote comes back whole, its numbers and its empty cells too', async () => {
  const [one] = await openSheets(new File([xlsxOf('Stock', ['Name', 'Pieces'], [['Vase', 3], [undefined, 12]], 0)], 'stock.xlsx'), none)
  expect(one!.cells).toEqual([['Name', 'Pieces'], ['Vase', '3'], ['', '12']])
})
it('a file too big to hold is refused before it is read', async () => {
  LIMITS.file = 10; let read = false; const file = new File(['x'.repeat(11)], 'a.csv'); file.arrayBuffer = async () => { read = true; return new ArrayBuffer(0) }
  await expect(openSheets(file, none)).rejects.toBeInstanceOf(TooBig); expect(read).toBe(false)
})
it('sheets that are each small enough are counted together', async () => {
  const one = row(cell('A1', 'x'.repeat(2000))), all = book([one, one, one]); LIMITS.open = 5000
  await expect(readXlsx(all)).rejects.toBeInstanceOf(TooBig); expect(await readXlsx(book([one]))).toHaveLength(1)
})
it('a file that says it is smaller than it is gains nothing by it', async () => {
  const { deflateRawSync } = await import('node:zlib'), packed = deflateRawSync(bytes(row(cell('A1', 'x'.repeat(200_000))))), name = bytes('xl/workbook.xml'), at = 30 + name.length + packed.length, zip = new Uint8Array(at + 46 + name.length + 22), view = new DataView(zip.buffer)
  view.setUint32(0, 0x04034b50, true); view.setUint16(8, 8, true); view.setUint32(18, packed.length, true); view.setUint32(22, 5, true); view.setUint16(26, name.length, true); zip.set(name, 30); zip.set(packed, 30 + name.length)
  view.setUint32(at, 0x02014b50, true); view.setUint16(at + 10, 8, true); view.setUint32(at + 20, packed.length, true); view.setUint32(at + 24, 5, true); view.setUint16(at + 28, name.length, true); zip.set(name, at + 46)
  view.setUint32(at + 46 + name.length, 0x06054b50, true); view.setUint16(at + 56 + name.length, 1, true); view.setUint32(at + 62 + name.length, at, true)
  LIMITS.open = 100_000; await expect(readXlsx(zip)).rejects.toBeInstanceOf(TooBig)
  LIMITS.open = usual.open; expect(await readXlsx(zip)).toEqual([])
})
it('lines with one cell far to the right are counted by the room they take', async () => {
  const wide = book([row(cell('OJ1', '1')).repeat(20)]); expect((await readXlsx(wide))[0]!.cells).toHaveLength(20)
  LIMITS.cells = 2000; await expect(readXlsx(wide)).rejects.toBeInstanceOf(TooBig)
})
