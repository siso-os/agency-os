// origin: siso build. Tables as a workbook that every office opens: a sheet each, words as words, numbers as numbers, the names of the columns in bold. Nothing else. Pure.
import { zipOf } from '../print/zip.ts'

const safe = (words: string) => words.replace(/[&<>"]/g, (one) => `&#${one.charCodeAt(0)};`).replace(/[^\P{Cc}\t\n\r]/gu, ''), HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK = 'http://schemas.openxmlformats.org/package/2006', KIND = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
export type Cell = string | number | undefined

export interface Sheet { lists?: { range:string; sheet:string; last:number }[]; name: string; head: readonly string[]; rows: readonly (readonly Cell[])[] }

const cell = (one: Cell, bold: boolean) => (one === undefined || one === '' || (typeof one === 'number' && !Number.isFinite(one)) ? '<c/>' : typeof one === 'number' ? `<c><v>${one}</v></c>` : `<c t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${safe(one)}</t></is></c>`)
const row = (all: readonly Cell[], bold = false) => `<row>${all.map((one) => cell(one, bold)).join('')}</row>`
const sheetOf = ({ head, rows, lists = [] }: Sheet) => {
  const dropdowns = lists.map(({range,sheet,last}) => '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorStyle="information" sqref="'+safe(range)+'"><formula1>INDIRECT(&quot;&#39;'+safe(sheet)+'&#39;!$B$2:$B$'+last+'&quot;)</formula1></dataValidation>')
  const checks = lists.length ? '<dataValidations count="'+lists.length+'">'+dropdowns.join('')+'</dataValidations>' : ''

  const wide = head.map((one, n) => Math.min(48, Math.max(one.length, ...rows.slice(0, 200).map((each) => String(each[n] ?? '').length)) + 2))
  return `<worksheet xmlns="${MAIN}"><cols>${wide.map((one, n) => `<col min="${n + 1}" max="${n + 1}" width="${one}" customWidth="1"/>`).join('')}</cols><sheetData>${row(head, true)}${rows.map((one) => row(one)).join('')}</sheetData>${checks}</worksheet>`
}
/** A name an office takes: no signs of its own, 31 long, and no two alike. */
const named = (sheets: readonly Sheet[]) => sheets.reduce<string[]>((had, { name }, n) => {
  const plain = name.replace(/[\\/?*[\]:]/g, ' ').trim() || `${n + 1}`, taken = (one: string) => had.some((each) => each.toLowerCase() === one.toLowerCase())
  let now = plain.slice(0, 31)
  for (let again = 2; taken(now); again += 1) now = `${plain.slice(0, 31 - ` ${again}`.length)} ${again}`
  return [...had, now]
}, [])

export function bookOf(sheets: readonly Sheet[], at: number): Uint8Array<ArrayBuffer> {
  const files: [string, string][] = [
    ['[Content_Types].xml', `<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${KIND}.sheet.main+xml"/>${sheets.map((_, n) => `<Override PartName="/xl/worksheets/sheet${n + 1}.xml" ContentType="${KIND}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${KIND}.styles+xml"/></Types>`],
    ['_rels/.rels', `<Relationships xmlns="${PACK}/relationships"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${PACK}/relationships">${sheets.map((_, n) => `<Relationship Id="rId${n + 1}" Type="${DOC}/worksheet" Target="worksheets/sheet${n + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${DOC}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook xmlns="${MAIN}" xmlns:r="${DOC}"><sheets>${named(sheets).map((one, n) => `<sheet name="${safe(one)}" sheetId="${n + 1}" r:id="rId${n + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/styles.xml', `<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...sheets.map((one, n): [string, string] => [`xl/worksheets/sheet${n + 1}.xml`, sheetOf(one)]),
  ]
  return zipOf(files.map(([file, words]) => ({ name: file, bytes: new TextEncoder().encode(HEAD + words) })), at)
}
export const xlsxOf = (name: string, head: readonly string[], rows: readonly (readonly Cell[])[], at: number) => bookOf([{ name, head, rows }], at)
