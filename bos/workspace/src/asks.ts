// origin: siso build. Everything that stands still until somebody says something, from every module: what it is, whose it is, and what
// its yes and its no do. Home shows it, and the server sends the same to a phone and takes the same answer from its lock screen.
import { weeklyAsks } from './tables/weekly.ts'
import type { Box } from './base/box.ts'
import { rowName } from './base/links.ts'
import { through } from './apps/names.ts'
import { worthOf } from './chat/worth.ts'
import { isBlown, refused } from './hands/fuse.ts'
import { daysTo, go, to } from './base/words.ts'
import { asksOf as comingIn } from './people/asking.ts'
import { isNew, nextOf, waitsFor } from './people/stay.ts'
import { bringIn } from './people/ways-in.ts'
import { byNeed, once } from './base/need.ts'
import type { Ask } from './modules.tsx'
import { isOwner, works } from './base/line.ts'
import { answer } from './agents/jobs.ts'
import { foundIn, yesTo } from './talk/settle.ts'
import { agree, deedWaits, jobWaits, refuse, writesTo } from './hands/answer.ts'
import { canTick, dayOf, finish, heapsOf, workOf } from './mine/work.ts'
import { busyFor, rowsInHand } from './mine/busy.ts'
import { hrefOn, pageOn } from './roles/pages.ts'
import { deedSays } from './hands/told.ts'
import { toBeRead } from './yes/gate.ts'
import { turnSays } from './yes/held.ts'
import { dayAt, dayKey, dayWords } from './fields/values.ts'
import { hears as hearsOf } from './snags/snags.ts'
import { asksToSee } from './snags/ask.ts'
import { lacksOf as lacksPitch, noPitch, yesPitch } from './marketing/acts.ts'
import { COPY_COSTS } from './watch/copies.ts'
import { makeOne } from './watch/make-one.ts'
import { mayFill, noCopy, yesCopy } from './marketing/copy/acts.ts'
import { foundIn as wrongIn, placeOf } from './marketing/copy/batch.ts'
import { passes } from './marketing/copy/check.ts'
import { maySayPitch } from './marketing/may.ts'
import { heldBy } from './marketing/price.ts'
import { leftFor } from './remind/left.ts'
import { soonOver } from './stock/goods.ts'
import { runsOutSays } from './asks-unless.ts'
import { seesOrders, shortOf } from './stock/shelf.ts'
import { many } from './stock/stock-words.ts'
import { GATHERED_ASKS } from './asks-kinds.ts'
import type { GatheredAskId } from './base/gather.ts'
import { stockOf } from './stock/stock.ts'

/** How many are to be rung, for the bar (`callsNow`). */
export { todayFor } from './calls/who.ts'

/** What waits for `box.me`, module by module, in the house's language. */
export const asksFor = (lang: 'en' | 'vi') => { const t = (en: string, viet: string) => (lang === 'vi' ? viet : en); return {
  words: (box: Box): Ask[] => box.all('copy').flatMap((one): Ask[] => { const at = one.state === 'asks' ? placeOf(box, one.good) : undefined; return at && mayFill(box, box.one('person', box.me), one.good) ? [{ id: one.id, at: one.at, by: one.by, title: at.name, unseen: true, line: t('Words for this product wait for your yes', 'Mô tả sản phẩm chờ bạn duyệt'), href: to('words', 'check', one.id), refuse: (why) => noCopy(box, one.id, why), yes: passes(wrongIn(box, one)) ? { label: t('Say yes', 'Duyệt'), run: () => yesCopy(box, one.id) } : { label: t('Put right', 'Sửa lại'), opens: true, run: () => go('words', 'check', one.id) } }] : [] }),
  posts: (box: Box): Ask[] => [...box.all('pitch').filter((one) => one.state === 'asks' && maySayPitch(box, box.one('person', box.me), one.by)).map((one): Ask => ({ id: one.id, at: one.at, by: one.by, until: one.when ? Date.parse(one.when) : undefined, title: one.title ?? one.words.trim().split('\n')[0]!.slice(0, 80), unseen: true, line: t('A post waits for your yes', 'Bài đăng chờ bạn duyệt'), href: to('posts', 'at', one.id), refuse: (why) => noPitch(box, one.id, why), yes: lacksPitch(box, one).length ? { label: t('Put right', 'Sửa lại'), opens: true, run: () => go('posts', 'at', one.id) } : { label: t('Say yes', 'Duyệt'), run: () => yesPitch(box, one.id) } })), ...box.all('pitch').filter((one) => heldBy(box, one) && (one.by === box.me || isOwner(box.one('person', box.me)))).map((one): Ask => ({ id: `held ${one.id}`, need: 'late', at: one.said?.at ?? one.at, by: one.by, until: one.when ? Date.parse(one.when) : undefined, title: one.title ?? one.words.trim().split('\n')[0]!.slice(0, 80), line: t('Its price has changed, so it does not go out', 'Giá đã đổi nên bài chưa được đăng'), href: to('posts', 'at', one.id) }))],
  // Somebody who asks to come in, and the one next step of whoever is new, where it is yours.
  people: (box: Box): Ask[] => [
    ...(isOwner(box.one('person', box.me)) ? comingIn(box) : []).map(({ id, asks }): Ask => ({ id, at: asks!.at, worth: Infinity, title: t(`${asks!.name} asks to come in`, `${asks!.name} xin vào làm việc ở đây`), line: asks!.email, href: to('people'), yes: { label: t('Let them in', 'Cho vào'), run: () => { bringIn(box, { ...asks!, team: box.one('house', 'house')?.joins?.team, boss: box.me }, id) } }, no: { label: t('No', 'Không'), run: () => box.drop('stay', id) } })),
    ...box.all('stay').flatMap((stay): Ask[] => {
      const person = box.one('person', stay.id), next = person && works(person) && isNew(stay) ? nextOf(box, stay, box.me) : undefined
      // A first shift comes by itself on its day.
      if (!person || !next || next.step.sees === 'shift' || !waitsFor(box, stay, next.step).includes(box.me)) return []
      const own = stay.id === box.me, day = stay.first ? dayWords(stay.first) : ''
      return [{ id: `${stay.id} ${next.step.id}`, ...(own ? { need: 'rest' as const } : {}), at: next.back?.at ?? stay.trail.at(-1)?.at ?? stay.at, by: own ? undefined : stay.id, title: next.step.paper ? t(`Sign “${next.step.paper.title}”`, `Ký “${next.step.paper.title}”`) : next.step.words, line: [own ? t('Your first days', 'Những ngày đầu của bạn') : person.name, next.back ? `${t('Opened again', 'Mở lại')}: ${next.back.why ?? ''}` : day && t(`first day ${day}`, `ngày đầu ${day}`)].filter(Boolean).join(' · '), href: to('people', stay.id, 'start'), yes: { label: t('Open', 'Mở'), opens: true, run: () => go('people', stay.id, 'start') } }]
    }),
  ],
  // What somebody wrote waits by itself; pages that broke stand there as one.
  snags: (box: Box): Ask[] => { if (!hearsOf(box)) return []; const fresh = box.all('snag').filter((one) => one.state === 'new'), broke = fresh.filter((one) => one.how !== 'said'); return [...fresh.filter((one) => one.how === 'said').map((one): Ask => ({ id: one.id, at: one.at, by: one.by, title: one.words, line: `${asksToSee(one.words) ? t('Asks to see more', 'Xin được xem thêm') : t('Something is not right', 'Có chỗ chưa đúng')}${one.title ? `: ${one.title}` : ''}`, href: to('problems', one.id) })), ...(broke.length ? [{ id: `broke ${broke.map((one) => one.id).sort().at(-1)}`, at: Math.max(...broke.map((one) => one.at)), title: broke.length === 1 ? t('A page broke', 'Một trang bị lỗi') : t(`${broke.length} pages broke`, `${broke.length} trang bị lỗi`), line: [...new Set(broke.map((one) => one.title ?? one.page))].slice(0, 3).join(', '), href: to('problems') }] : [])] },
  // What a rule of the house holds until somebody says yes.
  yes: (box: Box): Ask[] => box.all('deed').filter((one) => one.state === 'asks' && !!one.gates && deedWaits(box, one).includes(box.me)).map((one): Ask => ({ id: one.id, at: one.at, by: one.by, title: deedSays(box, one, lang), line: [turnSays(box, one), one.why].filter(Boolean).join('. '), href: to('yes', one.id), yes: toBeRead(one) ? { label: t('See the cost', 'Xem giá vốn'), opens: true, run: () => go('yes', one.id) } : { label: t('Yes', 'Duyệt'), run: () => agree(box, one) }, no: { label: t('No', 'Không'), run: () => refuse(box, one) }, refuse: (why) => refuse(box, one, why), changes: one.changes, worth: worthOf(box, one.changes) })),
  agents: (box: Box): Ask[] => [
    // It was told no again and again, and stopped by itself: an owner lets it go on, or leaves it.
    ...(isOwner(box.one('person', box.me)) ? box.all('person').filter((one) => one.agent && !one.off && !one.left && isBlown(box, one)).map((one): Ask => ({ id: `fuse-${one.id}`, /* What an agent may do is an owner's to say, with its page before them. */ worth: Infinity, at: Math.max(0, ...box.all('deed').filter((each) => each.by === one.id && each.state === 'no').map((each) => each.said?.at ?? 0)), by: one.id, title: t(`${one.name} stopped by itself`, `${one.name} đã tự dừng`), line: t(`${refused(box, one)} of its wishes were refused one after the other`, `${refused(box, one)} đề nghị liên tiếp bị từ chối`), href: to('agents', one.id), yes: { label: t('Let it go on', 'Cho làm tiếp'), run: () => { box.patch('person', one.id, { lit: Date.now() }) } } })) : []),
      ...box.all('job').filter((one) => one.state === 'asks' && one.ask && jobWaits(box, one).includes(box.me)).map((one): Ask => ({ id: one.id, at: one.at, by: one.agent, /* A question in free words may be about any sum. */ worth: Infinity, title: one.ask!.words, line: one.title, href: to('agents', one.id), yes: { label: t('Yes, go on', 'Duyệt'), run: () => answer(box, one, true, t('Yes, go on', 'Duyệt')) }, no: { label: t('No', 'Không'), run: () => answer(box, one, false, t('No', 'Không')) }, refuse: (why) => answer(box, one, false, why) })),
      ...box.all('job').flatMap((job): Ask[] => { const deeds = job.on?.at ? foundIn(box.all('deed'), job.id).filter((one) => one.state === 'asks' && !one.gates && deedWaits(box, one).includes(box.me)) : []; return deeds.length ? [{ id: job.id, at: deeds.at(-1)!.at, by: job.agent, title: job.title, line: deeds.map((one) => deedSays(box, one, lang)).join(' · '), href: to('talk', job.on!.id, job.on!.at), yes: { label: t('Yes, all of it', 'Duyệt tất cả'), run: () => yesTo(box, deeds, new Set()) }, no: { label: t('No', 'Không'), run: () => yesTo(box, deeds, new Set(deeds.map((one) => one.id))) }, changes: deeds.flatMap((one) => one.changes), whole: deeds.map((one) => ['deed', one]), worth: worthOf(box, deeds.flatMap((one) => one.changes)) }] : [] }),
      ...box.all('deed').filter((one) => one.state === 'asks' && !one.gates && !writesTo(one) && !box.one('job', one.job)?.on?.at && deedWaits(box, one).includes(box.me)).map((one): Ask => ({ id: one.id, at: one.at, by: one.by, title: deedSays(box, one, lang), line: one.app ? [through(one.app.name, lang).replace(/^./, (first) => first.toUpperCase()), one.why].filter(Boolean).join('. ') : one.why, ...(one.app ? { app: one.app.name } : {}), href: to('agents', one.id), yes: { label: t('Yes, do it', 'Duyệt'), run: () => agree(box, one) }, no: { label: t('No', 'Không'), run: () => refuse(box, one) }, refuse: (why) => refuse(box, one, why), changes: one.changes, worth: worthOf(box, one.changes) })),
    ],
  // What a rule may not send to a customer by itself: a whole day of them is one thing to do.
  // A change to a page they write in, proposed by somebody who reads it.
  ...(Object.fromEntries(
    Object.entries(GATHERED_ASKS).map(([id, run]) => [id, (box: Box): Ask[] => run(box, lang)]),
  ) as Record<GatheredAskId, (box: Box) => Ask[]>),
  // What has to be ordered, a shelf at a time, for whoever owns the place and whoever counted it or ordered last.
  tables: (box: Box): Ask[] => [...weeklyAsks(box, lang), ...box.all('table').filter((one) => stockOf(one)).flatMap((table): Ask[] => { const short = shortOf(box, table), out = short.flatMap((one) => one.out ?? [])[0], n = short.length, unless = runsOutSays(short, lang, dayKey(Date.now())) ?? ''
      return short.some((one) => seesOrders(box, one)) ? [{ id: `order ${table.id}`, need: short.some((one) => one.stand === 'none') ? 'money' : 'rest', at: dayAt(dayKey(Date.now())), ...(out ? { until: dayAt(out) } : {}), title: n === 1 ? t(`Order ${short[0]!.name}`, `Đặt thêm ${short[0]!.name}`) : t(`Order ${n} things`, `Đặt thêm ${n} món`), line: n === 1 ? [many(short[0]!.level ?? 0, short[0]!.unit), t('left', 'còn lại')].join(' ') : unless || short.slice(0, 4).map((one) => one.name).join(', '), unless, href: to('tables', table.id, 'order') }] : [] }), ...box.all('table').filter((one) => stockOf(one)).flatMap((table): Ask[] => { const over = isOwner(box.one('person', box.me)) ? soonOver(box, table) : [], first = over[0], day = first?.lot.batch.until ?? ''
      return first ? [{ id: `date ${table.id}`, need: first.lot.past ? 'late' : 'money', at: dayAt(dayKey(Date.now())), until: dayAt(day), title: first.lot.past ? t(`${rowName(box, first.row.id)} is past its date`, `${rowName(box, first.row.id)} đã quá hạn dùng`) : t(`Use up ${rowName(box, first.row.id)} first`, `Dùng ${rowName(box, first.row.id)} trước`), line: [`${many(first.lot.left, '')} ${t('best before', 'dùng trước')} ${dayWords(day)}`, over.length > 1 ? t(`and ${over.length - 1} more`, `và ${over.length - 1} lô nữa`) : ''].filter(Boolean).join(', '), href: to('tables', table.id, 'row', first.row.id) }] : [] }), ...leftFor(box).map((one): Ask => { const n = one.who.length, off = one.day ? daysTo(dayAt(one.day)) : 0, day = one.day && (off === 0 ? t('for today', 'cho hôm nay') : off === 1 ? t('for tomorrow', 'cho ngày mai') : `${t('for', 'cho')} ${dayWords(one.day)}`)
      return { id: `${one.rule.id} ${one.day ?? one.row.id}`, at: one.at, ...(one.day ? { until: dayAt(one.day) } : {}), title: day ? `${n === 1 ? `${t('Remind', 'Nhắc')} ${one.who[0]}` : t(`Remind ${n} customers`, `Nhắc ${n} khách`)} ${day}` : `${t('Write to', 'Nhắn cho')} ${one.who.join(', ')}`, line: day ? (n > 1 ? one.who.slice(0, 4).join(', ') : one.table.name) : rowName(box, one.row.id), href: day ? to('tables', one.table.id, 'remind', one.day) : to('tables', one.table.id, 'remind', one.row.id, one.rule.id) } })],
  settings: (box: Box): Ask[] => {
    if (!isOwner(box.one('person', box.me))) return []
    const last = box.all('notice').filter((one) => one.to === box.me && !one.read && one.wrong?.includes('offsite')).sort((a, z) => z.at - a.at)[0]
    // Whoever has read of it has made none: it stands until the server has a good one.
    const bad = box.all('notice').filter((one) => one.to === box.me && one.backup).sort((a, z) => z.at - a.at)[0]?.backup
    return bad ? [{ id: 'copies', need: 'loss', at: bad.since, title: t('There is no good backup', 'Chưa có bản sao lưu an toàn'), line: t(...COPY_COSTS[bad.wrong]), href: to('settings', 'runs'), ...(bad.make && box.source.watch ? { yes: { label: t('Make one now', 'Tạo ngay một bản'), run: () => makeOne(box, (wrong) => t(...COPY_COSTS[wrong])), now: { going: t('Making one', 'Đang tạo'), did: t('The backup is made', 'Đã có bản sao lưu'), not: t('There is still no good backup', 'Vẫn chưa có bản sao lưu an toàn') } } } : {}) }] : last ? [{ id: 'offsite', need: 'late', at: last.at, title: t('The copy in another place needs you', 'Bản sao ngoài máy chủ cần bạn'), line: last.words, href: to('settings', 'data') }] : []
  },
} }
/** One's own tasks that are due today or before, as things that need them. What an agent has in hand is not theirs to do now. */
export function tasks(box: Box, now = Date.now()): Ask[] {
  const me = box.one('person', box.me), today = dayKey(now); if (!me || me.agent || me.access === 'guest') return []
  const vi = box.one('house', 'house')?.lang === 'vi', on = rowsInHand(box), heaps = heapsOf(workOf(box, me.id, now), today, me.sort)
  return (['late', 'today'] as const).flatMap((heap) => heaps.get(heap)!.filter((one) => !on.has(one.id) && hrefOn(box, one.href)).map((one): Ask => { const day = dayOf(one) ?? today; return { id: one.of === 'round' ? one.id : `task ${one.key}`, task: true, need: heap === 'late' || one.late ? 'late' : 'rest', at: dayAt(day), until: dayAt(day), title: one.title, line: one.inside ?? one.where, href: one.href, ...(!canTick(one) ? {} : { yes: { label: vi ? 'Xong' : 'Done', run: () => finish(box, one) } }) } }))
}
/** All of it, in the order to do it. */
export const asksOf = (box: Box, lang: 'en' | 'vi'): Ask[] => once(Object.values(asksFor(lang)).flatMap((one) => one(box))).sort(byNeed(Date.now(), box.me))
/** What agents have in hand for this person. */
export const agents = busyFor
/** Where the name of an ask here is not the name of its place. */
const PLACE: Partial<Record<string, string>> = { snags: 'problems' }
/** How many things need this person: the figure on their phone, worked out where there is no page. The places they do not have ask nothing, as on their own page. */
export function countFor(box: Box, lang: 'en' | 'vi', now = Date.now()): number {
  const me = box.one('person', box.me), all = Object.entries(asksFor(lang)).map(([id, ask]) => ({ id: PLACE[id] ?? id, ask }))
  const open = all.filter((one) => pageOn(box, one.id, me))
  return once([...open.flatMap((one) => one.ask(box)).filter((one) => hrefOn(box, one.href, me)), ...tasks(box, now)]).length
}

/** The same shelf and order as the stock question. Only read pictures for the leading request. */
export function restockPreview(box: Box, id: string) {
  const table = box.one('table', id.slice('order '.length))
  if (!table) return
  const short = shortOf(box, table), field = table.sell?.picture
  return { count: short.length, goods: short.slice(0, 3).map(({ row, name }) => {
    const value = field ? row.values[field] : undefined, picture = Array.isArray(value) ? value[0] : value
    return { id: row.id, name, src: typeof picture === 'string' ? picture : undefined }
  }) }
}
