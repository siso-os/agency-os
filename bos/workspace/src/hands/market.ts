// origin: siso build. Marketing for agents: what is worth talking about, what has no words yet, what the adverts need; and to write a post or the words of a
// product. A person says yes to both: nothing written here is out, or on a product, before that.
import { worked, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { newId, type Copy, type Stint } from '../base/model.ts'
import { askPitch, EMPTY, lacksOf, savePitch } from '../marketing/acts.ts'
import { workOf, type Thing } from '../marketing/adverts/today.ts'
import { foundIn, placeOf, toWrite } from '../marketing/copy/batch.ts'
import { passes, type Found } from '../marketing/copy/check.ts'
import { pushesInBites } from '../marketing/push.ts'
import {
  postLinksReportOf,
  recordPostLinks,
  undoPostLink,
  type RecordPostLinkItem,
} from '../marketing/door.ts'
import { major } from '../base/money-say.ts'
import { dayKey } from '../fields/values.ts'
import { goodsOf } from '../till/goods.ts'
import { fieldBy, pick, rowBy, Wrong } from './names.ts'

const MOST = 25
const WRONG: Record<Found['is'], string> = { none: 'nothing is written', number: 'nobody gave this figure', unit: 'another unit than the product has', boast: 'nothing proves this', price: 'a price is typed in', reach: 'a link or a number to call', fact: 'its field cannot hold this', same: 'the same words as', markup: 'hidden markup block', tech: 'technology name not in product record', hedge: 'vague hedge phrase', footnote: 'needs a footnote (*)', origin: 'origin does not match product record', guarantee: 'refund guarantee % does not match policy', banned: 'banned brand-voice word', claim: 'unbacked claim', seoTitle: 'SEO title check failed', seoDesc: 'SEO description check failed', seoSlug: 'URL slug check failed', seoLink: 'internal link count out of range', seoH2: 'no H2 contains main keyword', cliche: 'cliché opening phrase', short: 'few letters:', long: 'many letters:', shouts: 'capitals', signs: 'signs', near: 'much like' }
function thingWords(one: Thing, currency: string): string {
  const money = (n: number) => `${major(Math.round(n), currency)} ${currency}`, worth = `about ${money(one.money)} a day, ${one.sure === 'sure' ? 'sure' : one.sure === 'fairly' ? 'fairly sure' : 'not sure yet'}`
  if (one.is === 'move') return `Move ${money(one.move.money)} a day from “${one.move.fromName}” to “${one.move.toName}”: ${worth}`
  if (one.is === 'ahead') return `Next week ${one.net} spends more than it brings: ${worth}`
  const what = { spent: 'spend', each: 'cost of one result', back: 'sales for each coin', rate: 'share that pressed' }[one.odd.what]; return `“${one.odd.name}”: ${what} is ${one.odd.up ? 'over' : 'under'} its usual on ${one.odd.day} (advert/${one.odd.id}): ${worth}`
}
const stands = (box: Box): string => worked(box, 'market', () => standsInBites(box))
function* standsInBites(box: Box): Bites<string> {
  const goods = goodsOf(box)
  yield
  const push = yield* pushesInBites(box, goods, dayKey(Date.now()))
  yield
  const todo = toWrite(box, goods, push.list.map((one) => one.id)), mine = box.all('copy').filter((one) => one.state === 'todo' || one.state === 'no'), pages = box.all('outlet').filter((one) => !one.off), house = box.one('house', 'house')!
  const adverts = box.all('advert').filter((one) => !one.off), money = adverts.some((one) => one.currency === house.currency) ? house.currency : adverts[0]?.currency, work = money ? workOf(adverts, money) : undefined
  return [
    push.list.length ? `Worth talking about now: ${push.list.map((one) => `${one.name} (row/${one.id})`).join('; ')}` : '', pages.length ? `Pages: ${pages.map((one) => `${one.name} on ${one.net}`).join('; ')}` : 'No page to post on yet.',
    mine.length ? `Words you were asked for: ${mine.slice(0, MOST).map((one) => `${placeOf(box, one.good)?.name ?? ''} (row/${one.good})${one.said?.no ? `, sent back: ${one.said.no}` : ''}`).join('; ')}` : '',
    todo.length ? `Without words or facts, ${todo.length}: ${todo.slice(0, MOST).map((one) => `${one.good.name} (row/${one.good.id}): ${one.lacks.map((field) => field.name).join(', ')}`).join('; ')}` : '',
    work && money ? `Adverts, figures up to ${work.until}. ${work.things.map((one) => thingWords(one, money)).join('. ') || 'Nothing has to change'}. Advice, not something measured; budgets are changed by people.` : '',
  ].filter(Boolean).join('\n')
}
/** `post`: its words, `{price}` where the price goes. `on`: pages, with commas. `words`: by product, its words and its facts by their names. */
export function marketFor(box: Box, given: { post?: string; product?: string; on?: string; when?: string; words?: Record<string, Record<string, unknown>> }): string {
  const out: string[] = []
  if (given.post) {
    const open = box.all('outlet').filter((one) => !one.off), to = (given.on ?? '').split(',').filter((one) => one.trim()).map((said) => pick(open, (one) => one.name, said.trim(), 'page', 'outlet').id), when = (given.when ?? '').trim().replace(' ', 'T')
    if (when && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) throw new Wrong('when: 2026-12-24 19:30.')
    const one = savePitch(box, { ...EMPTY, words: given.post, good: given.product ? rowBy(box, given.product).id : '', to: to.length ? to : open.slice(0, 1).map((each) => each.id), when }), lacks = lacksOf(box, one)
    if (!lacks.length) askPitch(box, one.id)
    out.push(lacks.length ? `Kept as a draft (posts/at/${one.id}): it lacks ${lacks.map((each) => each.what).join(', ')}. The price is written {price}.` : `The post waits for a yes (posts/at/${one.id}).`)
  }
  for (const [name, said] of Object.entries(given.words ?? {})) {
    const row = rowBy(box, name), at = placeOf(box, row.id); if (!at) throw new Wrong(`${name} is not something that is sold with words of its own.`)
    if (!said || typeof said !== 'object') throw new Wrong('words: {"row/…": {"words": "…", "Size": "20 cm"}}.')
    const facts = Object.fromEntries(Object.entries(said).filter(([key]) => key !== 'words').map(([key, value]) => { const field = fieldBy(at.table, key); if (!at.facts.includes(field)) throw new Wrong(`${key} is no fact of a product. There is: ${at.facts.map((one) => one.name).join(', ')}.`); return [field.id, String(value ?? '')] })), words = String(said.words ?? '').trim(), found = foundIn(box, { good: row.id, words, facts }), bad = found.filter((one) => one.stops)
    if (!passes(found)) throw new Wrong(`${at.name}: ${bad.map((one) => `${WRONG[one.is]}${one.said ? ` “${one.said}”` : ''}`).join('; ')}. Use only what its row says.`)
    const was = box.all('copy').find((one) => one.good === row.id && one.state !== 'yes'), next = { state: 'asks', words, facts } as const satisfies Partial<Copy>
    if (was) { const { said: _, ...rest } = was; box.put('copy', { ...rest, ...next }) } else box.put('copy', { id: newId(), good: row.id, by: box.me, at: Date.now(), ...next })
    out.push(`${at.name}: the words wait for a yes.`)
  }
  return out.length ? out.join('\n') : stands(box)
}

/** MCP tool: bulk record 1..50 published channel post links with auto-channel detection, dedupe, and 24h undo. */
export function recordPostLinksTool(
  box: Box,
  given: { items?: unknown; text?: unknown; channel?: unknown },
): string {
  const me = box.one('person', box.me)
  const items = Array.isArray(given.items) ? (given.items as RecordPostLinkItem[]) : undefined
  const res = recordPostLinks(box, me, {
    ...(items ? { items } : {}),
    ...(typeof given.text === 'string' ? { text: given.text } : {}),
    ...(typeof given.channel === 'string' ? { channel: given.channel } : {}),
    via: 'mcp',
  })
  if (!res.ok) {
    const why: Record<typeof res.stop, string> = {
      denied: 'Permission denied: your role cannot record marketing post links.',
      empty: 'Give at least one item or pasted line.',
      too_many: 'At most 50 post links per call.',
      invalid_channel: 'Unknown channel. Use facebook, instagram, tiktok, youtube, google_business, or web.',
    }
    throw new Wrong(why[res.stop])
  }
  for (const ch of res.changes) {
    if (ch.of === 'stint' && ch.now) box.put('stint', ch.now as Stint)
  }
  return JSON.stringify({
    ok: true,
    batchId: res.batchId,
    undoUntil: res.undoUntil,
    summary: res.summary,
    items: res.items,
  })
}

/** MCP tool: undo a recorded post link or bulk batch within 24 hours. */
export function undoPostLinkTool(
  box: Box,
  given: { id?: unknown; batchId?: unknown },
): string {
  const me = box.one('person', box.me)
  const res = undoPostLink(box, me, {
    ...(typeof given.id === 'string' ? { id: given.id } : {}),
    ...(typeof given.batchId === 'string' ? { batchId: given.batchId } : {}),
  })
  if (!res.ok) {
    const why: Record<typeof res.stop, string> = {
      denied: 'Permission denied: only the author or an owner with marketing rights can undo this post link.',
      not_found: 'Post link not found.',
      window_expired: 'The 24-hour undo window has passed.',
      invalid: 'Provide id or batchId to undo.',
    }
    throw new Wrong(why[res.stop])
  }
  for (const ch of res.changes) {
    if (ch.of === 'stint' && !ch.now) box.drop('stint', ch.item)
  }
  return JSON.stringify({ ok: true, undoneIds: res.undoneIds })
}

/** MCP tool: staff self-report ("what did I do today/this week?") and missing products per channel. */
export function postLinksReportTool(
  box: Box,
  given: { channel?: unknown; day?: unknown; actor?: unknown; limit?: unknown },
): string {
  const me = box.one('person', box.me)
  const res = postLinksReportOf(box, me, {
    ...(typeof given.channel === 'string' ? { channel: given.channel } : {}),
    ...(typeof given.day === 'string' ? { day: given.day } : {}),
    ...(typeof given.actor === 'string' ? { actorId: given.actor } : {}),
    ...(typeof given.limit === 'number' ? { limit: given.limit } : {}),
  })
  if (!res.ok) {
    throw new Wrong(res.stop === 'denied' ? 'Permission denied.' : 'Unknown channel.')
  }
  return JSON.stringify({ ok: true, ...res.report })
}
