// origin: siso build. Two people, one thing. An edit is what it changed, not the whole item: it is laid over the item as it stands,
// so somebody else's work on another part of it stays.
type Thing = Record<string, unknown>
const field = (item: Thing, key: string) => key === 'dayPlan' && item[key] === undefined ? [] : item[key]
const thing = (one: unknown): one is Thing => !!one && typeof one === 'object' && !Array.isArray(one)
/** Lines, fields, blocks of a page: a list whose items have a name of their own is changed item by item. */
const named = (one: unknown): one is (Thing & { id: string })[] => Array.isArray(one) && one.every((item) => thing(item) && typeof item.id === 'string')
/** Something drawn on a board has a version of its own, so it is taken whole: half of one and half of another is neither. */
const whole = (one: Thing) => 'versionNonce' in one || logo(one) || count(one)
/** A logo too, and it is sent whole: what is said about a picture is of no use without it. */
const logo = (one: Thing) => 'wide' in one && 'reads' in one
/** What somebody counted on a shelf: how many, on that day, less what had gone by then. */
const count = (one: Thing) => 'n' in one && 'on' in one && 'by' in one
/** When and by whom: it follows every edit, so it never says two edits are about the same part. */
const TOLD = new Set(['at', 'by', 'edited'])
/** Put there by the server when it is kept (`server/sight.ts`, `signed`), so whoever made the thing never had it in hand. */
const SEALED = new Set(['maker', 'stood', 'took', 'cell', 'days', 'pay', 'late', 'saw', 'version'])

export function same(a: unknown, z: unknown): boolean {
  if (a === z) return true
  if (Array.isArray(a) && Array.isArray(z)) return a.length === z.length && a.every((one, n) => same(one, z[n]))
  if (!thing(a) || !thing(z)) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(z)])
  for (const key of keys) if (!same(a[key], z[key])) return false
  return true
}
function lists(was: (Thing & { id: string })[], now: (Thing & { id: string })[], here: (Thing & { id: string })[]) {
  const had = new Map(was.map((one) => [one.id, one])), next = new Map(now.map((one) => [one.id, one]))
  let out = here.filter((one) => next.has(one.id) || !had.has(one.id)).map((one) => { const a = had.get(one.id), z = next.get(one.id); return z ? (a ? (onto(a, z, one) as typeof one) : z) : one })
  const stays = now.filter((one) => had.has(one.id)).map((one) => one.id), before = was.filter((one) => next.has(one.id)).map((one) => one.id)
  if (!same(stays, before)) {
    // The edit put them in another order: those it knew stand as it says, the others stay behind the one they were behind.
    const place = new Map(stays.map((id, n) => [id, n])); let last = -1
    out = out.map((one, n) => ({ one, n, at: place.has(one.id) ? (last = place.get(one.id)!) : last })).sort((a, z) => a.at - z.at || a.n - z.n).map(({ one }) => one)
  }
  // What was added at the very end stays at the very end, behind what somebody else added there first: a list of what happened keeps its order.
  const last = now.findLastIndex((one) => had.has(one.id))
  now.forEach((one, n) => { if (had.has(one.id) || out.some((other) => other.id === one.id)) return; if (n > last) { out.push(one); return } const after = now.slice(0, n).findLast((other) => out.some((held) => held.id === other.id)); out.splice(after ? out.findIndex((other) => other.id === after.id) + 1 : 0, 0, one) })
  return out
}
/** The item as it stands (`here`) with one edit (`was` to `now`) laid over it. Null is an item that is not there: an edit of
 *  something thrown away does not bring it back. */
export function onto<T>(was: T | null, now: T | null, here: T | null): T | null {
  if (now === null || was === null) return now
  if (here === null || here === was || !thing(was) || !thing(now) || !thing(here)) return here === null ? null : now
  const out: Thing = { ...here }
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    // The first and last personal picks are list edits too, including on rollback.
    const a = field(was, key), z = field(now, key), at = field(here, key)
    if (same(a, z)) continue
    // Two who each put the first of a list there both have theirs in it.
    const next = thing(a) && thing(z) && thing(at) && !whole(z) ? onto(a, z, at) : named(a) && named(z) && named(at) ? lists(a, z, at) : a === undefined && named(z) && named(at) ? lists([], z, at) : z
    if (next === undefined) delete out[key]; else out[key] = next
  }
  return out as T
}
/** Somebody says that theirs counts: that is what they changed, laid over the thing as it stands, and over nothing they left alone. Of what they made
 *  themselves every word is theirs, and what others have put in beside it stays. */
export const insist = <T>(was: T | null, now: T | null, here: T | null): T | null => onto(was ?? (part(now, here) as T | null), now, here)
/** As much of a thing as another one speaks of. */
const part = (of: unknown, here: unknown): unknown => thing(of) && thing(here) && !whole(of) ? Object.fromEntries(Object.keys(of).filter((key) => key in here).map((key) => [key, part(of[key], here[key])])) : named(of) && named(here) ? here.filter((one) => of.some((other) => other.id === one.id)) : here
/** An edit without the parts it left alone: what is sent and written down, so a page with a picture in it is not sent again for a
 *  word. Laid over an item it gives the same. A list goes whole, its order says something. */
export function slim<T>(was: T | null, now: T | null): { was: T | null; now: T | null } {
  if (!thing(was) || !thing(now) || logo(was) || logo(now) || count(was) || count(now)) return { was, now }
  // Finishing a count confirms every reviewed quantity, even when only the state changed.
  if (was.do === 'count' && Array.isArray(was.lines) && now.state === 'done') return { was, now }
  const a: Thing = {}, z: Thing = {}
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    if (same(was[key], now[key])) continue
    const part = slim(was[key], now[key])
    if (part.was !== undefined) a[key] = part.was
    if (part.now !== undefined) z[key] = part.now
  }
  return { was: a as T, now: z as T }
}
/** Does what this edit did still stand? Not when somebody has changed the same part since, or put more into what it made. */
export function stands(was: unknown, now: unknown, here: unknown): boolean {
  if (!thing(was) || !thing(now)) return now === null || now === undefined ? here === null || here === undefined : thing(now) && thing(here) ? [...new Set([...Object.keys(now), ...Object.keys(here)])].every((key) => TOLD.has(key) || same(now[key], here[key]) || (!(key in now) && SEALED.has(key))) : same(now, here)
  if (!thing(here)) return false
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].every((key) => {
    // The first and last personal picks are list edits too, including on rollback.
    const a = field(was, key), z = field(now, key), at = field(here, key)
    if (TOLD.has(key) || same(a, z)) return true
    if (thing(a) && thing(z)) return stands(a, z, at)
    if (named(a) && named(z) && named(at)) { const had = new Map(a.map((one) => [one.id, one])), next = new Map(z.map((one) => [one.id, one])), now_ = new Map(at.map((one) => [one.id, one])); return [...new Set([...had.keys(), ...next.keys()])].every((id) => same(had.get(id), next.get(id)) || stands(had.get(id) ?? null, next.get(id) ?? null, now_.get(id) ?? null)) }
    return same(z, at)
  })
}
