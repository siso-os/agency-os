// origin: siso build. A screen that was read (read.ts) put in place, and changed while somebody goes on typing: what stays the same keeps
// its place in the box, so the page moves and does not blink. And the sentences to begin with, made of what this business has.
import type { Box } from '../base/box.ts'
import { newId, type Part, type PartOf, type Screen, type Table } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { roomFor } from '../numbers/fit.ts'
import { stateOf, type Told } from './read.ts'
import { partsOf } from './say.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a) === JSON.stringify(z)
/** The room a part takes until somebody says otherwise. */
export function roomOf(what: PartOf): Pick<Part, 'wide' | 'tall'> {
  switch (what.is) {
    case 'number': return what.as ? roomFor(what.as) : { wide: 6 }
    case 'rows': return what.as === 'queue' ? { wide: 6, tall: true } : what.as === 'calendar' ? { wide: 8, tall: true } : { wide: 12, tall: true }
    case 'page': case 'picked': return { wide: 6, tall: true }
    case 'asks': return { wide: 6, tall: true }
    case 'team': case 'talk': case 'round': case 'form': case 'today': case 'waits': return { wide: 4, tall: true }
    default: return { wide: 12 }
  }
}
const GROUND: [RegExp, string][] = [[/kitchen|cook|food|bakery|bep|banh/, 'kitchen pass'], [/coffee|cafe|bar\b|ca phe/, 'coffee roaster'], [/bike|xe dap/, 'bike workshop'], [/workshop|repair|garage|parts|stock|warehouse|xuong|kho/, 'parts shelf'], [/print|\bin\b/, 'print workshop'], [/deliver|driver|route|van|giao hang/, 'delivery vans'], [/clinic|patient|care|benh|kham/, 'clinic room'], [/salon|hair|beauty|toc/, 'salon mirror'], [/gym|class|tap/, 'gym floor'], [/site|build|cong trinh/, 'building site'], [/garden|plant|flower|vuon|hoa/, 'plant nursery'], [/law|legal|luat/, 'law library'], [/front|desk|reception|lobby|le tan|quay/, 'clean lobby'], [/key|room|hotel|phong/, 'key hooks'], [/owner|boss|money|chu|tien/, 'rainy city'], [/morning|open|sang|mo cua/, 'fields and river'], [/boat|sea|harbour|cang/, 'harbour']], USUAL = ['long table', 'terrazzo and brass', 'mountain road', 'folded cloth']
const FIRST = (one: Part) => (one.what.is === 'press' ? 0 : one.what.is === 'number' ? 1 : 2)
/** Its own place in the bar at the top, for the first three. One for a wall is opened once and stays there. */
const inBar = (box: Box, name = '') => (box.all('screen').filter((one) => one.top).length < 3 && !/\b(tv|wall|big screen)\b|màn hình lớn|trên tường/i.test(name)) || undefined
/** Puts what was read on this screen, and takes off what is not said any more. */
export function layOut(box: Box, id: string, told: Told, more: Partial<Screen> = {}, /** Somebody has laid it out by hand: only what is new finds a place. */ still = false): Screen {
  const had = partsOf(box.all('part'), id), left = [...had], now = box.one('screen', id), kept = new Map<PartOf, Part>()
  const wants = told.bits.flatMap((one) => (one.what ? [one.what] : [])).filter((one, n, all) => all.findIndex((each) => same(each, one)) === n)
  const take = (what: PartOf, fits: (one: Part) => boolean) => { const at = left.findIndex(fits); if (at >= 0 && !kept.has(what)) kept.set(what, left.splice(at, 1)[0]!) }
  for (const what of wants) take(what, (one) => same(one.what, what))
  for (const what of wants) if (!kept.has(what)) take(what, (one) => one.what.is === what.is)
  return box.together(() => {
    for (const { fresh } of told.bits) if (fresh && !box.one('table', fresh.id)) box.put('table', fresh)
    const name = told.name || now?.name || '', screen: Screen = { id, name, icon: told.icon, order: now?.order ?? Math.max(0, ...box.all('screen').map((one) => one.order)) + 1, ...(now?.ground ? { ground: now.ground } : {}), ...(now?.draft ? { draft: true } : {}), who: told.who, top: now?.top ?? inBar(box, more.name ?? told.name), by: now?.by ?? box.me, at: Date.now(), ...more }
    if (!screen.who?.length) delete screen.who
    // A picture nobody chose goes with the name.
    if (!screen.ground || (now && !more.ground && now.ground === groundOf(now.name, id))) screen.ground = groundOf(name, id)
    if (!same({ ...now, at: 0 }, { ...screen, at: 0 })) box.put('screen', screen)
    for (const one of left) box.drop('part', one.id)
    wants.forEach((what, n) => {
      const was = kept.get(what), part: Part = was ? { ...was, what, order: n + 1, ...(was.what.is === what.is && (what.is !== 'rows' || (was.what as { as?: string }).as === what.as) ? {} : { tall: undefined, set: undefined, ...roomOf(what) }) } : { id: newId(), screen: id, order: n + 1, what, ...roomOf(what), by: box.me, at: Date.now() }
      if (!was || !same(was, part)) box.put('part', part)
    })
    if (!still) for (const one of balance(partsOf(box.all('part'), id))) box.patch('part', one.id, { wide: one.wide, tall: one.tall, order: one.order })
    return screen
  })
}
export const groundOf = (name: string, id: string) => GROUND.find(([words]) => words.test(fold(name)))?.[1] ?? USUAL[[...id].reduce((n, one) => n + one.charCodeAt(0), 0) % USUAL.length]!
/** What to call it when nobody has said: the first thing on it. */
export const nameOf = (told: Told) => told.name || (told.bits.find((one) => one.what)?.words.replace(/^./, (one) => one.toUpperCase()).slice(0, 32).trim() ?? '')
/** Whether somebody has moved something: left alone it would stand otherwise. */
export const byHand = (box: Box, id: string) => balance(partsOf(box.all('part'), id)).length > 0
/** What is narrow between two that take a whole line goes up beside the first that has room, so neither stands alone. */
function together(rest: Part[]): Part[] {
  const out = [...rest], full = (one?: Part) => !one || one.wide === 12, alone = (n: number) => !full(out[n]) && full(out[n - 1]) && full(out[n + 1])
  for (const one of rest) { const n = out.indexOf(one); if (!alone(n) || [out[n - 1], out[n + 1]].some(long)) continue; const by = out.findIndex((each, at) => at !== n && alone(at) && each.wide + one.wide <= 12); if (by >= 0 && by < n) { out.splice(n, 1); out.splice(by + 1, 0, one) } }
  return out
}
const long = (one?: Part) => one?.what.is === 'rows' && one.wide === 12 && ['tickets', 'queue', 'gallery', 'calendar'].includes(one.what.as)
/** The same however it came about: from what the parts are, never from how they stood. Buttons and figures first; one list alone has the whole width, a few figures share it. */
function balance(parts: Part[]): Part[] {
  const said = parts.map((one): Part => ({ ...one, tall: undefined, ...roomOf(one.what) })).sort((a, z) => FIRST(a) - FIRST(z)), low = said.filter((one) => FIRST(one) === 1), others = said.filter((one) => FIRST(one) === 2), beside = low.length === 1 && low[0]!.wide <= 4 ? others.findIndex((one) => one.wide <= 8 || long(one)) : -1
  // One figure by itself is no line of its own: it stands as high as the first part that can make room for it.
  if (beside >= 0) others.splice(beside, 0, { ...low.pop()!, wide: 4, tall: true })
  const rest = together(others), order = [...said.filter((one) => FIRST(one) === 0), ...low, ...rest], figures = low.filter((one) => one.wide <= 4), wide = new Map<string, number>()
  if (figures.length && figures.length <= 4 && figures.length === low.length) for (const one of figures) wide.set(one.id, 12 / figures.length)
  if (rest.length === 1) wide.set(rest[0]!.id, 12)
  // A part of eight stands beside one of four, two of six beside each other; what is alone in its band takes all of it.
  let band: Part[] = []; const close = () => { const sum = band.reduce((n, one) => n + one.wide, 0); if (band.length && sum < 12) { const last = band.reduce((a, z) => (z.wide > a.wide ? z : a)); wide.set(last.id, last.wide + 12 - sum) } band = [] }
  // A long list gives up a third of its line to a narrow part that would have a line of its own.
  const narrow = (one?: Part) => !!one && one.wide <= 4
  const lone = rest.filter((one, n) => narrow(one) && !narrow(rest[n - 1]) && !narrow(rest[n + 1])); for (const one of lone) { const n = rest.indexOf(one), by = [rest[n - 1], rest[n + 1]].find((each) => long(each) && !wide.has(each!.id)); if (by) wide.set(by.id, 8) }
  // One by itself under two halves: three thirds.
  const bands = rest.reduce<Part[][]>((all, one) => { const last = all.at(-1), size = wide.get(one.id) ?? one.wide; if (last && last.reduce((n, each) => n + (wide.get(each.id) ?? each.wide), 0) + size <= 12) last.push(one); else all.push([one]); return all }, [])
  bands.forEach((one, n) => { const two = one.length === 1 && narrow(one[0]) && [bands[n - 1], bands[n + 1]].find((all) => all?.length === 2 && all.every((each) => each.wide === 6 && !wide.has(each.id))); if (two) for (const each of [...two, one[0]!]) wide.set(each.id, 4) })
  if (rest.length > 1) { for (const one of rest.map((each) => ({ ...each, wide: wide.get(each.id) ?? each.wide }))) { if (band.reduce((n, each) => n + each.wide, 0) + one.wide > 12) close(); band.push(one) } close() }
  return order.map((one, n) => ({ ...one, order: n + 1, wide: wide.get(one.id) ?? one.wide })).filter((one) => { const was = parts.find((each) => each.id === one.id)!; return was.order !== one.order || was.wide !== one.wide || !!was.tall !== !!one.tall })
}
/** What was tried in a copy, put in the box itself: the screen as it stands there and the tables it needs, and nothing else that was done there. */
export function keepScreen(box: Box, on: Box, id: string): void {
  const screen = on.one('screen', id); if (!screen) return
  const parts = partsOf(on.all('part'), id), needs = new Set(parts.flatMap(({ what }) => (what.is === 'press' ? (what.does.way === 'row' ? [what.does.table] : []) : what.is === 'number' ? [what.ask.table ?? ''] : 'table' in what ? [what.table] : [])))
  box.together(() => {
    for (const table of on.all('table')) if (needs.has(table.id) && !box.one('table', table.id)) box.put('table', table)
    box.put('screen', { ...screen, at: Date.now() })
    for (const one of partsOf(box.all('part'), id)) if (!parts.some((each) => each.id === one.id)) box.drop('part', one.id)
    for (const one of parts) if (!same(box.one('part', one.id), one)) box.put('part', one)
  })
}
export function makeScreen(box: Box, told: Told, name: string): Screen { return layOut(box, newId(), told, { name: nameOf(told) || name }) }
export const dropScreen = (box: Box, screen: Screen) => box.together(() => { for (const one of partsOf(box.all('part'), screen.id)) box.drop('part', one.id); box.drop('screen', screen.id) })

export interface Begin { name: string; icon: string; says: string }
/** What somebody could ask for here, said with the names this business uses. */
export function beginsFor(box: Box): Begin[] {
  const vi = box.one('house', 'house')?.lang === 'vi', t = (en: string, viet: string) => (vi ? viet : en), low = (one: string) => one.toLowerCase(), tables = [...box.all('table')].sort((a, z) => a.order - z.order)
  const work = tables.filter((one) => stateOf(one) && one.fields.some((field) => field.type === 'person')), tasks = work.find((one) => one.use === 'tasks') ?? work.at(-1), jobs = work.find((one) => one !== tasks) ?? tasks, people = tables.find((one) => one.fields.some((field) => field.type === 'phone' || field.type === 'email')), money = jobs?.fields.find((one) => one.type === 'money')
  const room = box.all('room').find((one) => one.kind === 'room' && one.id !== 'everyone' && !one.closed) ?? box.all('room').find((one) => one.id === 'everyone'), lists = box.all('list').filter((one) => !one.bin), says = (parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', '), state = (one: Table) => low(stateOf(one)!.field.name)
  return [
    { name: t('Front desk', 'Quầy lễ tân'), icon: 'Store:action', says: `${t('A screen for the front desk', 'Màn hình cho quầy lễ tân')}: ${says([t('customers waiting', 'khách đang chờ'), t('what is on today', 'lịch hôm nay'), t('who is on', 'ai đang làm'), people && t(`a button to add a ${low(people.one)}`, `nút thêm ${low(people.one)}`), room && t(`a button that tells ${room.name} "Somebody is here"`, `nút báo ${room.name} "Có khách tới"`)])}` },
    ...(jobs ? [{ name: t('Work board', 'Bảng việc'), icon: 'Wrench:warn', says: `${t('A screen for the wall', 'Màn hình cho bức tường')}: ${says([t(`how many late ${low(jobs.name)}`, `bao nhiêu ${low(jobs.name)} trễ`), t(`how many open ${low(jobs.name)}`, `bao nhiêu ${low(jobs.name)} chưa xong`), t(`${low(jobs.name)} as tickets`, `${low(jobs.name)} dạng phiếu`), t('who is on', 'ai đang làm')])}` }] : []),
    ...(tasks ? [{ name: t('My desk', 'Bàn của tôi'), icon: 'Sun:warn', says: `${t('My desk', 'Bàn của tôi')}: ${says([t(`my ${low(tasks.name)}`, `${low(tasks.name)} của tôi`), t(`details of the ${low(tasks.one)}`, `chi tiết ${low(tasks.one)}`), t('what waits for me', 'cần duyệt'), room && t(`the chat in ${room.name}`, `trò chuyện ở ${room.name}`)])}` }] : []),
    { name: t('The owner', 'Chủ'), icon: 'Banknote:ok', says: `${t('A screen for the owner', 'Màn hình cho chủ')}: ${says([t('money in by month', 'tiền vào theo tháng'), t('unpaid money', 'tiền sắp thu'), jobs && money && t(`total ${low(money.name)} of ${low(jobs.name)} by ${state(jobs)}`, `tổng ${low(money.name)} ${low(jobs.name)} theo ${state(jobs)}`), jobs && t(`${low(jobs.name)} by ${state(jobs)}`, `${low(jobs.name)} theo ${state(jobs)}`), t('what waits for me', 'cần duyệt')])}` },
    ...(lists.length ? [{ name: t('Opening', 'Mở cửa'), icon: 'Coffee:warn', says: `${t('A screen for the morning', 'Màn hình cho buổi sáng')}: ${says([t(`the checklist ${lists[0]!.name}`, `việc định kỳ ${lists[0]!.name}`), t('what is on today', 'lịch hôm nay'), t('who is on', 'ai đang làm'), t('a button to clock in', 'nút chấm công')])}` }] : []),
  ]
}
