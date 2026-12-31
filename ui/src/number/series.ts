// origin: siso build. Keep the actual rows in each bin so the amount and its drill-down cannot disagree.
export interface NumberPart { id: string; label: string; colour: string }
export interface NumberSelection { part?: string; day?: string }
export interface NumberBucket<T> { value: number; rows: T[] }
export interface NumberSeries<T> {
  all: NumberBucket<T>
  weekly: boolean
  days: string[]
  byDay: Map<string, NumberBucket<T>>
  parts: (NumberPart & { all: NumberBucket<T>; byDay: Map<string, NumberBucket<T>> })[]
}

const empty = <T,>(): NumberBucket<T> => ({ value: 0, rows: [] })
function include<T>(bucket: NumberBucket<T>, row: T, value: number) {
  bucket.value += value
  bucket.rows.push(row)
}
function put<T>(map: Map<string, NumberBucket<T>>, day: string, row: T, value: number) {
  const bin = map.get(day) ?? empty<T>()
  include(bin, row, value)
  map.set(day, bin)
}

/** Keys are sortable dates. Only dates with records are stops: no interpolation between due dates. A row without a day counts in its part and in the whole, and has no stop. */
export function numberSeries<T>(rows: readonly T[], parts: readonly NumberPart[], read: (row: T) => { day?: string | undefined; part: string; value: number }, total?: number): NumberSeries<T> {
  const all = empty<T>(), byDay = new Map<string, NumberBucket<T>>()
  if (total !== undefined) all.value = total
  const groups = parts.map(part => ({ ...part, all: empty<T>(), byDay: new Map<string, NumberBucket<T>>() }))
  const index = new Map(groups.map(part => [part.id, part]))
  for (const row of rows) {
    const { day, part, value } = read(row), group = index.get(part)
    if (!group || !Number.isFinite(value) || value < 0) throw new RangeError('Expected a defined segment and a non-negative value')
    if (total === undefined) all.value += value
    all.rows.push(row)
    include(group.all, row, value)
    if (!day) continue
    put(byDay, day, row, value)
    put(group.byDay, day, row, value)
  }
  const weekly = byDay.size > 40
  if (weekly) for (const map of [byDay, ...groups.map(group => group.byDay)]) {
    const entries = [...map]
    map.clear()
    for (const [day, bin] of entries) {
      const date = new Date(day + 'T00:00:00Z')
      date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
      const monday = date.toISOString().slice(0, 10), week = map.get(monday) ?? empty<T>()
      week.value += bin.value
      for (const row of bin.rows) week.rows.push(row)
      map.set(monday, week)
    }
  }
  return { all, weekly, byDay, days: [...byDay.keys()].sort(), parts: groups }
}

export function numberAt<T>(series: NumberSeries<T>, selection: NumberSelection): NumberBucket<T> {
  const group = selection.part ? series.parts.find(part => part.id === selection.part) : series
  if (!group) return empty<T>()
  return (selection.day ? group.byDay.get(selection.day) : group.all) ?? empty<T>()
}
