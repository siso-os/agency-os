import { cellsOf, splitOf } from '../../bank/csv.ts'
import { openSheets } from '../../sheets-in/xlsx.ts'
import { readReport, type Refused, type Report } from './file.ts'

function split(text: string) {
  const top = text.split(/\r?\n/, 15).join('\n')
  const width = (mark: string) => Math.max(0, ...cellsOf(top, mark).map(row => row.length))
  return [splitOf(top), ',', ';', '\t'].sort((a, b) => width(b) - width(a))[0]!
}

export async function readFile(file: File, currency: string, today: string): Promise<{ report: Report; sha256: string } | Refused> {
  try {
    const sheets = await openSheets(file, text => cellsOf(text, split(text)), { numbers: true })
    const results = sheets.map(sheet => readReport(sheet.cells, { currency, today }))
    const bad = results.find((one): one is Refused => 'wrong' in one && one.wrong !== 'none')
    if (bad) return bad
    const reports = results.filter((one): one is Report => !('wrong' in one))
    if (reports.length !== 1) return { wrong: reports.length ? 'sheets' : 'none' }
    const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const sha256 = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
    return { report: reports[0]!, sha256 }
  } catch { return { wrong: 'open' } }
}
