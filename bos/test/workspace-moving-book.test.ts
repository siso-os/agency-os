// A workbook from another system: joined cells, and files that claim to be bigger than they are or open to more than they say.
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { TooBig, readXlsx } from '../workspace/src/sheets-in/xlsx.ts'

/** A zip of these parts, each said to be as big as it is, or as big as `claims` says. */
function zip(parts: Record<string, string>, claims?: number): Uint8Array {
  const bodies: Buffer[] = [], heads: Buffer[] = []; let at = 0
  for (const [name, text] of Object.entries(parts)) { const label = Buffer.from(name), packed = deflateRawSync(Buffer.from(text)), local = Buffer.alloc(30), head = Buffer.alloc(46); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(label.length, 26); head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(8, 10); head.writeUInt32LE(packed.length, 20); head.writeUInt32LE(claims ?? Buffer.byteLength(text), 24); head.writeUInt16LE(label.length, 28); head.writeUInt32LE(at, 42); bodies.push(local, label, packed); heads.push(head, label); at += 30 + label.length + packed.length }
  const list = Buffer.concat(heads), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(heads.length / 2, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16); return new Uint8Array(Buffer.concat([...bodies, list, end]))
}
const book = (sheet: string) => ({ 'xl/workbook.xml': '<workbook><sheets><sheet name="A" r:id="r1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>', 'xl/worksheets/sheet1.xml': `<worksheet>${sheet}</worksheet>` }), words = (at: string, said: string) => `<c r="${at}" t="inlineStr"><is><t>${said}</t></is></c>`
describe('a workbook', () => {
  it('joined cells say their word on every line, and a joined figure is not said twice', async () => {
    const [sheet] = await readXlsx(zip(book(`<sheetData><row r="1">${words('A1', 'Town')}${words('B1', 'Name')}${words('C1', 'Owes')}</row><row r="2">${words('A2', 'North')}${words('B2', 'Ann')}<c r="C2"><v>5</v></c></row><row r="3">${words('B3', 'Bo')}</row></sheetData><mergeCells><mergeCell ref="A2:A3"/><mergeCell ref="C2:C3"/></mergeCells>`)))
    expect(sheet!.cells.map((line) => [line[0] ?? '', line[1] ?? '', line[2] ?? ''])).toEqual([['Town', 'Name', 'Owes'], ['North', 'Ann', '5'], ['North', 'Bo', '']])
  })
  it('that says it is too big, or is of nothing but air, is refused before a sheet is opened', async () => {
    await expect(readXlsx(zip(book('<sheetData/>'), 200_000_000))).rejects.toThrow(TooBig); await expect(readXlsx(zip(book(' '.repeat(20_000_000))))).rejects.toThrow(TooBig); await expect(readXlsx(zip(Object.fromEntries(Array.from({ length: 20_001 }, (_, n) => [`p${n}`, '']))))).rejects.toThrow(TooBig)
  })
})
