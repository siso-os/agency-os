// origin: siso build. What a rule could not send to a customer by itself. Home asks for this on every page, so it stands by itself and is short.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { rowName } from '../base/href.ts'
import type { Row, Rule, Table } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { dayAt, momentAt, optionOf, timeIn } from '../fields/values.ts'

const DAY = 86_400_000
const OFF = /\b(cancel\w*|called off|call off|no.?show|did not come|lost|declined|waiting list|waitlist|huy|da huy|vang mat|khong den|danh sach cho)\b/
/** Called off, never came, or only on the list for a free place: nobody is told to come. */
export const isOff = (table: Table, row: Row) => table.fields.some((field) => field.type === 'choice' && OFF.test(fold(optionOf(field, row.values[field.id])?.label ?? '')))
/** The date a table is about: the one its reminder names, else the one with an hour. */
export const dateOf = (table: Table, rule?: Rule) => table.fields.find((one) => one.type === 'date' && (rule?.when.is === 'day' ? one.id === rule.when.field : one.hour))

export interface Left { rule: Rule; table: Table; /** All of one day, or the one row. */ day?: string; row: Row; at: number; who: string[] }
/** What the rules could not send by themselves and nobody has sent since: heaps of a day, and single ones. */
export function leftFor(box: Box, now = Date.now()): Left[] {
  const out = new Map<string, Left>(), me = box.one('person', box.me)
  for (const rule of box.all('rule')) {
    if (!rule.on || !('table' in rule.when) || !rule.then.some((act) => act.do === 'write')) continue
    const maker = box.one('person', rule.by), table = box.one('table', rule.when.table), days = rule.when.is === 'day' ? rule.when.days : 0, field = table && dateOf(table, rule); if (!table || (maker && !maker.left && !maker.agent ? rule.by !== box.me : !isOwner(me))) continue
    for (const ran of box.all('ran')) {
      const all = ran.rule === rule.id && ran.at > now - 3 * DAY ? ran.did.flatMap((one) => one.hand ?? []) : [], row = all.length ? box.one('row', ran.on?.id) : undefined; if (!row || row.bin || isOff(table, row)) continue
      const value = field ? String(row.values[field.id] ?? '') : '', day = days < 0 ? value.slice(0, 10) : undefined; if (days < 0 && (timeIn(value) ? momentAt(value) : dayAt(value) + DAY) <= now) continue
      const who = all.filter((one) => (row.told?.[one]?.at ?? 0) < ran.at).map((one) => rowName(box, one)); if (!who.length) continue
      const key = `${rule.id} ${day ?? row.id}`, had = out.get(key); if (had) { had.who = [...new Set([...had.who, ...who])]; had.at = Math.min(had.at, ran.at) } else out.set(key, { rule, table, ...(day ? { day } : {}), row, at: ran.at, who })
    }
  }
  return [...out.values()]
}
