// Product imports and splits read the same workbook formats and clipboard quoting.
import { cellsOf } from '../sheets-in/bring.ts'
import { openSheets } from '../sheets-in/xlsx.ts'
import { fromTable, fromWords, toWords } from '../tables/sheet.ts'

export { cellsOf, toWords }
export async function firstSheet(file:File) {
  const [first]=await openSheets(file,cellsOf)
  return first?.cells
}
export const pastedCells=(data:DataTransfer)=>fromTable(data.getData('text/html')) ?? fromWords(data.getData('text/plain'))
