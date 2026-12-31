// The button presser in parts: `npm run check -- --part 2/4` presses every fourth page, here or on another machine, and
// `npm run check -- --built --add-up` puts the parts' reports together. Added up, every page was pressed by exactly one part, or it is red.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const PART = /^press-part-(\d+)of(\d+)\.json$/
/** `2/4` as { at: 2, of: 4 }. */
export function parsePart(raw) {
  const [at, of] = (/^([1-9]\d?)\/([1-9]\d?)$/.exec(raw) ?? []).slice(1).map(Number)
  if (!at || at > of) throw new Error(`--part takes a part of a number, as 2/4, not "${raw}"`)
  return { at, of }
}
export const partFile = ({ at, of }) => `press-part-${at}of${of}.json`
export const pagesOfPart = (pages, { at, of }) => pages.filter((_, n) => n % of === at - 1)
/** What was built: parts that pressed another build do not add up to this one. */
export const buildMark = (app) => createHash('sha256').update(readFileSync(join(app, 'dist/index.html'))).digest('hex')
/** The reports the parts left in a folder. */
export const partReports = (folder) => readdirSync(folder).filter((one) => PART.test(one)).sort().map((name) => ({ name, report: JSON.parse(readFileSync(join(folder, name), 'utf8')) }))

/** The parts as one report, and what is wrong with them as parts: a page no part pressed, a page two parts pressed, a part of another build. */
export function addUp(pageIds, parts, build) {
  const by = new Map(pageIds.map((id) => [id, []])), wrong = []
  for (const { name, report } of parts) {
    if (report.build !== build) wrong.push(`${name}: it pressed another build than the one here`)
    for (const id of new Set((report.pages ?? []).filter((one) => one.status === 'measured').map((one) => one.page.name))) by.get(id)?.push(name)
  }
  for (const [id, names] of by) if (names.length !== 1) wrong.push(names.length ? `${id}: pressed by ${names.length} parts (${names.join(', ')})` : `${id}: pressed by no part`)
  const sum = (key) => parts.reduce((n, one) => n + (one.report[key] ?? 0), 0)
  return { wrong, report: { measuredPages: sum('measuredPages'), totalFound: sum('totalFound'), totalPressed: sum('totalPressed'), totalFaults: sum('totalFaults'), faults: parts.flatMap((one) => one.report.faults ?? []), pages: parts.flatMap((one) => one.report.pages ?? []) } }
}

/** Why the presser leaves a control, in words. A control with no reason was seen only on a screen a press leads to. */
const WHY = {
  'limit:perPage': 'its page has more than the presser takes', 'limit:depth': 'they show only after a second press', 'limit:perGroup': 'they are further rows of one long list',
  'limit:opened': 'one press opened more than the presser follows', 'limit:window-repeat': 'the same menu had opened already', 'limit:twins': 'another with the same name was pressed',
  'skipped:blocked': 'it is not safe to press them (they send, delete, pay or sign out)', 'limit:time': 'time ran out',
}
/** What was pressed, said so that nobody reads more into green than was tried: `N different controls, M pressed, K left out because ...`. */
export function told(report) {
  const all = new Map()
  for (const page of report.pages ?? []) for (const { key, pressed, why } of page.controls ?? []) {
    const one = all.get(key) ?? { pressed: false }
    all.set(key, { pressed: one.pressed || pressed, why: one.why ?? (why === 'seen:pressed-before' ? undefined : why) })
  }
  const left = [...all.values()].filter((one) => !one.pressed), reasons = new Map()
  for (const { why } of left) { const said = WHY[why] ?? 'they are on a screen only a press leads to'; reasons.set(said, (reasons.get(said) ?? 0) + 1) }
  const because = [...reasons].sort((a, z) => z[1] - a[1]).map(([said, n]) => `${n} because ${said}`).join('; ')
  return `${all.size} different controls, ${all.size - left.length} pressed, ${left.length} left out${because ? `: ${because}` : ''}`
}

/** How many pages were really seen, and which were not. */
export function opened(asked, not = []) {
  return `${asked.length} pages: ${asked.length - not.length} seen, ${not.length} not seen${not.length ? ` (${not.map((one) => one.id).join(', ')})` : ''}`
}
/** The line a pressing run ends on: the pages, then what was pressed. */
export function summary(report) {
  return `${opened(report.asked ?? Array.from({ length: report.measuredPages }), report.notSeen)}. ${told(report)}`
}
