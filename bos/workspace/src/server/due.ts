// origin: partner. What goes out by itself, and whether it is still needed when its turn comes: what a customer has to hear of their visit, by
// mail or as a text, and a word on the owner's Telegram. That word says what kind of thing it is, its number and nothing else.
import type { Box } from '../base/box.ts'
import { careDone, careOf, careWords, mayTell } from '../after/care.ts'
import { askCaseWords, askWords, OPEN as HOW_OPEN, toAsk, toAskCases, wasAsked, wasAskedCase } from '../customers/how.ts'
import { newKey } from '../doors/keys.ts'
import { chaseDue, chaseReady, chaseStopReason, readChaseName, recordChaseSent } from '../debts/chase.ts'
import { onBill, tillOf } from '../order-rules/pay.ts'
import { lettersOf } from '../print/letters.ts'
import { toMail } from '../repeats/acts.ts'
import { billMail } from '../repeats/mail.ts'
import { dayIn } from '../calendar/times.ts'
import { sureOf } from '../base/phones.ts'
import { heldBack } from '../goods/ready.ts'
import { stillTurn, toldThem, wordsDue } from '../goods/back.ts'
import { isWaiting } from '../order-rules/waits.ts'
import { toTell, wasTold, type Due } from '../booking/tell.ts'
import type { Lang } from '../base/model.ts'
import { onShelf, slugOf, stands } from '../shop/goods.ts'
import { readShop } from '../shop/settings.ts'
import { shopsOf, webOf } from '../shop/shops.ts'
import { KINDS_SAID } from '../send/names.ts'
import { levelOf } from '../watch/level.ts'
import { FRESH, headOf, type Morning } from '../daily/morning.ts'
import type { BigTables } from './big-tables.ts'
import type { Leaving, Post, Send } from './send.ts'

const HOUR = 3_600_000
const nameOf = ({ what, visit, of }: Due) => `${what}.${visit.id}.${of}`
/** How they can be reached: what is urgent rings their phone first, the rest is mail. */
function waysOf(box: Box, { thread: { who }, what }: Due): Pick<Post, 'way' | 'to'>[] {
  const mail = who.handle?.includes('@') ? [{ way: 'email' as const, to: who.handle }] : [], number = who.phone && sureOf(box, who.phone), text = number ? [{ way: 'sms' as const, to: `+${number}` }] : []
  return what === 'remind' ? [...mail, ...text] : [...text, ...mail]
}
/** A word for the owners: what kind of thing, its number, one button. */
export const ringFor = (box: Box, kind: string, code: string, page: string, address?: string): Pick<Post, 'way' | 'to' | 'words' | 'link' | 'kind'> => {
  const vi = box.one('house', 'house')!.lang === 'vi' ? 1 : 0, said = KINDS_SAID[kind]![vi]
  return { way: 'telegram', to: 'team', kind, words: code ? `${said} · ${code}` : said, ...(address?.startsWith('https:') ? { link: { words: vi ? 'Mở' : 'Open', to: `${address.replace(/\/$/, '')}/#/${page}` } } : {}) }
}
/** The address of a thing in the first shop that is open and has it. */
export const pageIn = (box: Box, address?: string) => (thing: string, lang: Lang): string | undefined => {
  const row = box.one('row', thing), table = box.one('table', row?.table), house = box.one('house', 'house'); if (!address?.startsWith('https:') || !row || !table || !house || !stands(table, row) || heldBack(table, row, house)) return undefined
  const site = shopsOf(box).find((one) => one.on && onShelf(one.shop?.only, table, row)); if (!site) return undefined
  const { langs } = readShop(site.shop), all = langs?.length ? langs : [house.lang]
  return `${webOf(site, address)!}/${all.slice(1).includes(lang) ? `${lang}/` : ''}products/${slugOf(String(row.values[table.fields[0]!.id] ?? ''))}/${row.id}`
}
/** The sums of the morning, by the ways out that were picked. An address of ours at the hour we chose: the night of customers is not asked. */
export async function sendMorning(box: Box, send: Pick<Send, 'add'>, { words, own = words, set, by, day, now = Date.now(), address }: { words: string; /** The same for an owner, who knows of every customer. */ own?: string; set: Morning; by: string; day: string; now?: number; address?: string }): Promise<void> {
  const house = box.one('house', 'house')!, one = { kind: 'morning', words, by, alone: false, until: now + FRESH * 60_000 }
  const mail = set.email?.trim().toLowerCase(), isOwn = box.all('person').some((each) => each.access === 'owner' && !each.agent && !each.left && !!mail && each.email?.trim().toLowerCase() === mail)
  if (set.email) await send.add({ ...one, ...(isOwn ? { words: own } : {}), once: `morning.${day}.email`, way: 'email', to: set.email, head: `${house.name}: ${headOf(house.lang)}` }, now)
  if (set.telegram) await send.add({ ...one, ...ringFor(box, 'morning', '', '', address), words: `${headOf(house.lang)}\n${words}`, once: `morning.${day}.telegram` }, now)
}
/** Puts what is due into the line. What stands there already is not put there again. */
export async function lineUp(box: Box, send: Pick<Send, 'add' | 'rules' | 'since'>, { now = Date.now(), link, address, big }: { now?: number; link?: (key: string) => string; address?: string; big?: BigTables }): Promise<number> {
  const { on } = await send.rules(), house = box.one('house', 'house')!, owner = box.all('person').find((one) => one.access === 'owner' && !one.agent && !one.left)?.id ?? '', vi = house.lang === 'vi' ? 1 : 0
  let n = 0
  const put = async (one: Post) => { if ('id' in (await send.add(one, now))) n += 1 }
  if (on.email || on.sms) for (const one of toTell(box, now, link)) {
    const by = (one.way === 'hand' || (one.way === 'talk' && !on.whatsapp)) && waysOf(box, one).find(({ way }) => on[way])
    if (by) await put({ ...by, once: nameOf(one), kind: one.what, about: one.visit.id, head: `${house.name}: ${KINDS_SAID[one.what]![vi]}`, words: one.words, by: one.visit.who ?? owner, alone: true, until: one.what === 'held' ? one.visit.held!.until : one.visit.start + (one.what === 'late' ? HOUR : 0) })
  }
  // A thing they wait for is back: once, and only to those whose turn it is.
  if (on.email || on.sms) for (const { wait, head, words, ways } of wordsDue(box, now, pageIn(box, address))) {
    const by = ways[0]?.way === 'talk' && on.whatsapp ? undefined : ways.find((one) => one.way !== 'talk' && on[one.way])
    if (by && by.way !== 'talk') await put({ way: by.way, to: by.to, once: `back.${wait.id}.${wait.due}`, kind: 'restock', about: wait.id, head, words, by: wait.by, alone: true, until: now + 48 * HOUR })
  }
  // The care of what they bought: only whoever said they may be asked, once for each time it comes round.
  if (on.email || on.sms) for (const one of careOf(box, dayIn(now, house.zone))) if (mayTell(box, one)) {
    const row = box.one('row', one.row)!, said = (type: 'email' | 'phone') => { const field = box.one('table', row.table)?.fields.find((each) => each.type === type), value = field && row.values[field.id]; return value ? String(value) : undefined }
    const mail = said('email'), phone = said('phone') ?? one.phone, number = phone && sureOf(box, phone), by = on.email && mail?.includes('@') ? { way: 'email' as const, to: mail } : on.sms && number ? { way: 'sms' as const, to: `+${number}` } : undefined
    if (by) await put({ ...by, once: `care.${one.id}`, kind: 'care', about: one.id, head: `${house.name}: ${one.rule.words}`, words: careWords(box, one), by: owner, alone: true, until: now + 14 * 24 * HOUR })
  }
  // Automatic payment reminders: off until turned on and the first round was shown for a yes.
  if ((on.email || on.sms) && chaseReady(house)) for (const one of chaseDue(box, dayIn(now, house.zone), { on, ...(link ? { link } : {}) })) {
    await put({ way: one.way, to: one.to, once: one.once, kind: 'chase', about: one.bill.id, head: one.head, words: one.words, by: owner, alone: true, until: now + 48 * HOUR })
  }
  // The bills that repeat, each with the address of its paper. Whoever was too late to send one finds it with the late ones.
  if (on.email && link && box.all('repeat').length) for (const one of toMail(box, link, now)) await put({ way: 'email', to: one.to, once: `repeat.${one.bill.id}`, kind: 'repeat', about: one.bill.id, ...billMail(house, one), by: one.bill.by, alone: true, until: now + 48 * HOUR })
  // "How was it?" by email or SMS when not on an active WhatsApp/web thread: off until house.asks is set.
  if ((on.email || on.sms) && link && house.asks) {
    const head = `${house.name}: ${KINDS_SAID.how![vi]}`
    for (const one of toAsk(box, now)) if (one.way === 'hand') {
      const phone = one.phone && sureOf(box, one.phone), by = on.email && one.email?.includes('@') ? { way: 'email' as const, to: one.email } : on.sms && phone ? { way: 'sms' as const, to: `+${phone}` } : undefined
      if (by) {
        const key = newKey(), staff = one.order.whose ?? one.order.by
        if ('id' in (await send.add({ ...by, once: `how.order.${one.order.id}`, kind: 'how', about: one.order.id, head, words: askWords(box, one, link(key)), by: staff, alone: true, until: now + HOW_OPEN * 24 * HOUR }, now))) {
          wasAsked(box, one.order, key, staff, now); n += 1
        }
      }
    }
    for (const one of toAskCases(box, now)) if (one.way !== 'talk') {
      const phone = one.phone && sureOf(box, one.phone), mail = one.email?.includes('@') ? one.email : undefined
      const by = one.way === 'email' && on.email && mail ? { way: 'email' as const, to: mail }
        : one.way === 'sms' && on.sms && phone ? { way: 'sms' as const, to: `+${phone}` }
        : on.email && mail ? { way: 'email' as const, to: mail }
        : on.sms && phone ? { way: 'sms' as const, to: `+${phone}` }
        : undefined
      if (by) {
        const key = newKey(), staff = one.thread.whose ?? owner
        if ('id' in (await send.add({ ...by, once: `how.case.${one.thread.id}`, kind: 'how', about: one.thread.id, head, words: askCaseWords(box, one, link(key)), by: staff, alone: true, until: now + HOW_OPEN * 24 * HOUR }, now))) {
          wasAskedCase(box, one.thread, key, staff, now); n += 1
        }
      }
    }
  }
  if (on.telegram) {
    // Not what was there before it was switched on.
    const from = Math.max(now - HOUR, await send.since('telegram'))
    const recentOrders = big ? big.queryWhere('order', "COALESCE(json_extract(value, '$.at'), 0) >= ? AND json_extract(value, '$.placed') IS NOT NULL", from) : box.all('order')
    for (const one of recentOrders) if (one.placed && (one.state === 'confirmed' || isWaiting(one)) && one.at >= from) await put({ ...ringFor(box, 'order', one.number, `orders/${one.id}`, address), once: `order.${one.id}`, about: one.id, by: owner, alone: true, until: now + 6 * HOUR })
    // Ten of them in an hour are one word.
    for (const one of box.all('deed')) if (one.state === 'asks' && one.at >= from) await put({ ...ringFor(box, 'deed', '', 'yes', address), once: `deed.${Math.floor(one.at / HOUR)}`,  by: owner, alone: true, until: now + 6 * HOUR })
    // Whether that may come at any hour, the house says; else it comes in the morning (`server/watch.ts`).
    if (levelOf(house, 'customers') === 'now') for (const one of box.all('snag')) if (one.how === 'outside' && one.state === 'new' && (one.last ?? one.at) >= from) await put({ ...ringFor(box, 'snag', '', 'problems', address), once: `snag.${Math.floor((one.last ?? one.at) / HOUR)}`, by: owner, alone: true, until: now + 6 * HOUR })
  }
  return n
}
const VISIT = new Set(['remind', 'late', 'held'])
export function stillWanted(box: Box, { kind, about, once }: Leaving, now = Date.now()): boolean {
  if (VISIT.has(kind)) return toTell(box, now).some((one) => nameOf(one) === once)
  if (kind === 'care') return careOf(box, dayIn(now, box.one('house', 'house')!.zone)).some((one) => one.id === about && mayTell(box, one))
  if (kind === 'chase') {
    const house = box.one('house', 'house'), bill = box.one('bill', about), { key: stepKey, owes } = readChaseName(about, once)
    if (!house || !chaseReady(house) || !bill || onBill(tillOf(box), bill).left !== owes) return false
    const today = dayIn(now, house.zone)
    if (bill.chase?.sent?.some((one) => one.step === stepKey || dayIn(one.at, house.zone) === today)) return false
    return chaseStopReason(box, bill, today) === null
  }
  if (kind === 'repeat') { const bill = box.one('bill', about); return !!bill && bill.state === 'sent' && tillOf(box).bill(bill).owes > 0 && lettersOf(box, 'bill', about).some((one) => !one.off) }
  if (kind === 'how') {
    const house = box.one('house', 'house'); if (!house?.asks) return false
    if (once.startsWith('how.case.')) { const thread = box.one('thread', about); return !!thread && !thread.stop && !thread.asked?.got }
    const order = box.one('order', about); return !!order && !order.asked?.got
  }
  if (kind === 'morning') return !!box.one('house', 'house')?.morning?.on
  if (kind === 'order') { const one = box.one('order', about); return !!one && (one.state === 'confirmed' || isWaiting(one)) }
  if (kind === 'restock') return stillTurn(box, about, Number(once.split('.').at(-1)), now)
  if (kind === 'deed') return box.all('deed').some((one) => one.state === 'asks')
  if (kind === 'snag') return box.all('snag').some((one) => one.how === 'outside' && one.state === 'new')
  return true
}
/** They know now, so it is off the list of whoever would have called them. */
export function hasGone(box: Box, { kind, about, once, way, dest, body }: Leaving, now = Date.now()) {
  if (kind === 'restock') { const one = box.one('wait', about); if (one) toldThem(box, about, way === 'sms' ? 'sms' : 'mail', one.by) }
  if (kind === 'chase') {
    const bill = box.one('bill', about), house = box.one('house', 'house'), stepKey = readChaseName(about, once).key
    if (bill && house) {
      const baseId = stepKey.replace(/\.r\d+$/, ''), found = house.chase?.steps.find((one) => one.id === baseId)
      const parsed = body ? (() => { try { return JSON.parse(body) as { words?: string } } catch { return {} } })() : {}
      recordChaseSent(box, about, { step: stepKey, days: found?.days ?? 0, way: way === 'sms' ? 'sms' : 'email', to: dest ?? bill.email ?? '', at: now, words: parsed.words ?? found?.words ?? '' })
    }
  }
  const care = kind === 'care' && careOf(box).find((one) => one.id === about); if (care) careDone(box, care, 'told', undefined, ''); const visit = VISIT.has(kind) && box.one('visit', about); if (visit) wasTold(box, { visit, what: kind as Due['what'], of: Number(once.split('.').at(-1)) })
}
