// origin: siso build. Something worked out from all of a list, once for everybody who asks for it. What a page remembers of its own is gone when it is drawn
// anew before it ever stood (something it needs is still on its way), and two pages do not know of each other: both work the same out again.
const kept = new WeakMap<object, Map<string, { by: readonly unknown[]; value: unknown }>>()
/** `of`: what it is. `by`: all it is made from; it is made anew when one of these is another. Only the last one is kept. */
export function worked<T>(box: object, of: string, by: readonly unknown[], work: () => T): T {
  let all = kept.get(box); if (!all) kept.set(box, all = new Map())
  if (hasWorked(box, of, by)) return all.get(of)!.value as T
  const value = work(); all.set(of, { by, value }); return value
}
/** Whether that is there already, made from the same. */
export function hasWorked(box: object, of: string, by: readonly unknown[]): boolean {
  const had = kept.get(box)?.get(of); return !!had && had.by.length === by.length && had.by.every((one, n) => Object.is(one, by[n]))
}
