// origin: siso build. What of a row a phone has room for: whose it is and how it stands at a glance, the one figure at its right, what
// comes next. Read from the view, so moving a field up or hiding it is how anybody changes it.
import { fold } from '../base/fold.ts'
import type { Choice, Field, Row, Table, View } from '../base/model.ts'
import { doneOf, fieldsIn } from '../fields/api.ts'

export interface Face { picture?: Field; /** The one figure or day at the right. */ end?: Field; state?: Field; /** Under its name, in one line. */ under: Field[]; call?: Field }
const LONG = new Set(['long', 'picture', 'file', 'url', 'email', 'live', 'phone', 'rating'])
/** A day that says what it is by itself: one that something is due on, or that has an hour. Any other (born, joined, bought) needs its name beside it. */
export const speaks = (one: Field) => one.type === 'date' && !!(one.due || one.hour)
const isMoney = (one: Field) => one.type === 'money' || (one.type === 'sum' && !!one.currency)
export function faceOf(table: Table, view: View): Face {
  const [, ...shown] = fieldsIn(table, view), inGroups = new Set([view.group, ...(view.within ?? [])]), here = shown.filter((one) => !inGroups.has(one.id))
  const state = here.find((one) => one.id === doneOf(table)?.field.id) ?? here.find((one) => one.type === 'choice' && one.options?.some((each) => each.tone !== 'neutral'))
  // Of several amounts the last is what they come to: a count, a price, a total.
  const sorted = here.find((one) => one.id === view.sort[0]?.field && ['date', 'money', 'number', 'percent', 'sum'].includes(one.type)), figures = here.filter((one) => one.type === 'number' || one.type === 'percent')
  const end = here.find((one) => one.id === table.stock?.field) ?? here.filter(isMoney).at(-1) ?? sorted ?? here.find(speaks) ?? (figures.length === 1 ? figures[0] : undefined)
  const left = here.filter((one) => one !== state && one !== end && !LONG.has(one.type) && !isMoney(one)), under = left.slice(0, 3), day = left.find((one) => one.type === 'date')
  if (day && end?.type !== 'date' && !under.includes(day)) under[2] = day
  const picture = table.fields.find((one) => one.id === view.cover) ?? here.find((one) => one.type === 'picture'), call = shown.find((one) => one.type === 'phone')
  return { ...(picture ? { picture } : {}), ...(end ? { end } : {}), ...(state ? { state } : {}), under, ...(call ? { call } : {}) }
}

const DAY = /^(day|date|when|on|at|time|ngay|gio|thoi gian|luc)$/
/** What stands before a day that does not say what it is: nothing, when its name is only "Day". */
export const nameOf = (one: Field) => (speaks(one) || DAY.test(fold(one.name).trim()) ? '' : `${one.name} `)

/** The state after this one, on the way to done. A row that is done, or was called off after it, goes nowhere by itself. */
export function onwardOf(table: Table, row: Row): { field: Field; choice: Choice; /** Where a long push takes it. */ last: Choice } | undefined {
  const done = doneOf(table); if (!done || row.bin) return undefined
  const all = done.field.options ?? [], last = all.findIndex((one) => one.id === done.done.id), at = all.findIndex((one) => one.id === row.values[done.field.id])
  return at < last ? { field: done.field, choice: all[at + 1]!, last: done.done } : undefined
}
