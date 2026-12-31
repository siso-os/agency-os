// origin: siso build. Everything that does not hold in what a workspace is about to open with, all of it at once: a row in a table that
// is not there, a value under a column nobody has, a link to nothing, half a cent. `npm run build` ends with it.
import { KINDS, type Bill, type Held, type Kinds } from '../base/model.ts'
import { stockOf, isCount } from '../stock/stock.ts'
import { list } from '../fields/values.ts'

const DAY = /^\d{4}-\d{2}-\d{2}$/
export function faultsIn(held: Held): string[] {
  const faults: string[] = [], all = <K extends keyof Kinds>(of: K) => (held[of] ?? []) as Kinds[K][], ids = new Map(KINDS.map((of) => [of, new Set(all(of).map((one) => (one as { id: string }).id))])), has = (of: keyof Kinds, id: unknown) => ids.get(of)!.has(String(id)), say = (words: string) => { faults.push(words) }
  for (const of of KINDS) { const seen = new Set<string>(); for (const { id } of all(of) as { id: string }[]) { if (!id) say(`Something of the kind ${of} has no id.`); else if (seen.has(id)) say(`Two of the kind ${of} have the id ${id}.`); seen.add(id) } }
  const person = (id: unknown, where: string) => { if (id !== undefined && id !== '' && !has('person', id)) say(`${where}: nobody has the id ${String(id)}.`) }
  if (!all('house').length) say('There is no house: start from bare().')
  if (!all('person').some((one) => one.access === 'owner' && !one.agent && !one.left)) say('Nobody is an owner, so nobody can let anybody in.')
  for (const one of all('person')) person(one.boss, `${one.name}, who they answer to`)
  const tables = new Map(all('table').map((one) => [one.id, one]))
  for (const row of all('row')) {
    const table = tables.get(row.table), [first] = table?.fields ?? [], where = table ? `${table.name}, ${String((first && row.values[first.id]) ?? row.id)}` : ''
    if (!table) { say(`Row ${row.id} is in the table ${row.table}, which is not there.`); continue }
    for (const [key, value] of Object.entries(row.values)) {
      const field = table.fields.find((one) => one.id === key)
      if (!field) { say(`${where}: there is no column with the id ${key}. The ids are ${table.fields.map((one) => `${one.id} (${one.name})`).join(', ')}.`); continue }
      if (value === undefined || value === null || value === '') continue
      const at = `${where}, ${field.name}`
      if (field.type === 'person') for (const id of list(value)) person(id, at)
      if (field.type === 'link') for (const id of list(value)) if (!has('row', id)) say(`${at}: it leads to the row ${id}, which is not there.`)
      if (field.type === 'choice' || field.type === 'choices') for (const id of list(value)) if (!field.options?.some((one) => one.id === id)) say(`${at}: ${id} is none of its choices: ${field.options?.map((one) => one.id).join(', ')}.`)
      if (field.type === 'date' && !DAY.test(String(value).slice(0, 10))) say(`${at}: a day is written 2026-12-23, not ${String(value)}.`)
      if (['number', 'money', 'percent'].includes(field.type) && typeof value !== 'number' && !(isCount(value) && stockOf(table)?.field === field.id)) say(`${at}: ${String(value)} is not a number.`)
    }
  }
  for (const bill of all('bill') as Bill[]) {
    const at = `Invoice ${bill.number || bill.id}`
    for (const line of bill.lines) { if (!Number.isInteger(line.price)) say(`${at}, ${line.words}: a price is whole cents, not ${line.price}.`); if (!Number.isFinite(line.count)) say(`${at}, ${line.words}: ${line.count} is no count.`) }
    for (const day of [bill.sent, bill.due]) if (!DAY.test(day)) say(`${at}: a day is written 2026-12-23, not ${day}.`)
    if (bill.row && !has('row', bill.row)) say(`${at}: it is for the row ${bill.row}, which is not there.`)
  }
  for (const room of all('room')) for (const id of room.people) person(id, `Room ${room.name}`)
  for (const one of all('message')) { if (!has('room', one.room)) say(`A message (“${one.words.slice(0, 30)}”) is in the room ${one.room}, which is not there.`); person(one.by, `The message “${one.words.slice(0, 30)}”`) }
  for (const one of all('doc')) if (one.parent && !has('doc', one.parent)) say(`The page ${one.title}: it lies under ${one.parent}, which is not there.`)
  for (const one of all('duty')) { person(one.who, 'A shift'); if (one.post && !has('post', one.post)) say(`A shift is at the post ${one.post}, which is not there.`) }
  for (const one of all('shift')) person(one.who, 'Time on the clock')
  for (const one of all('leave')) person(one.who, 'Days off')
  for (const one of all('day')) for (const id of one.people) person(id, `${one.title} in the calendar`)
  return faults
}
