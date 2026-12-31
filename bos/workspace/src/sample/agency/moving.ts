// What the made-up agency brought in from the system it had before: who still owed what, one line of it put right here since, and the file it came from.
import type { Haul, Held, Row, Table } from '../../base/model.ts'
import type { Agency } from './open.ts'

const OWED: readonly [string, string, number, string][] = [
  ['Harbor Film', 'accounts@harborfilm.example', 1240.5, '2024-03-11'], ['Nightline', 'office@nightline.example', 380, '2024-05-02'], ['Lumiere Events', 'hello@lumiere.example', 2650, '2024-06-19'], ['Monsoon Stage', 'pay@monsoonstage.example', 0, '2024-07-08'], ['Lisbon Live', 'elena@lisbonlive.example', 915.25, '2024-08-21'], ['Sol Room', 'bookings@solroom.example', 1480, '2024-09-30'],
  ['Lantern House', 'desk@lantern.example', 64.9, '2024-10-14'], ['Nordic Cast', 'sofia@nordiccast.example', 3120, '2024-11-05'], ['Berlin Room', 'tomas@berlinroom.example', 540, '2025-01-17'], ['Saigon Stage', 'linh@saigonstage.example', 775.75, '2025-02-26'], ['West Cast', 'david@westcast.example', 1999, '2025-04-03'], ['Seoul Beat', 'hannah@seoulbeat.example', 420, '2025-05-12'],
]
export function movingOf({ at, t, currency }: Agency): Held {
  const came = at(-9), table: Table = { id: 'ag-owed', name: t('Open balances', 'Công nợ còn lại'), one: t('client', 'khách'), icon: 'Wallet', order: 40, by: 'iris', at: came, fields: [{ id: 'name', name: t('Name', 'Tên'), type: 'text' }, { id: 'email', name: t('Email', 'Thư điện tử'), type: 'email' }, { id: 'owes', name: t('Owes', 'Còn nợ'), type: 'money', currency }, { id: 'since', name: t('Client since', 'Khách từ'), type: 'date' }], views: [{ id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }] }
  const was = OWED.map(([name, email, owes, since]) => ({ name, email, owes, since })), row = was.map((values, n): Row => ({ id: `ag-owed-${n + 1}`, table: table.id, order: n + 1, by: 'iris', at: n === 2 ? at(-4) : came, made: came, values: n === 2 ? { ...values, owes: 2150 } : values })), cents = was.reduce((sum, one) => sum + Math.round(one.owes * 100), 0)
  const haul: Haul = { id: 'ag-haul-owed', file: t('Client balances.csv', 'Cong no khach.csv'), table: table.id, by: 'iris', at: came, source: 'client balances', own: t('Client no', 'Mã khách'), to: Object.fromEntries(table.fields.map((one) => [one.name, one.id])), lines: was.map((now, n) => ({ row: `ag-owed-${n + 1}`, made: true, was: {}, now, key: `k-${101 + n}` })), proof: { money: [{ field: 'owes', name: table.fields[2]!.name, currency, sourceCents: cents, landedCents: cents, diffCents: 0 }] } }
  return { table: [table], row, haul: [haul] }
}
