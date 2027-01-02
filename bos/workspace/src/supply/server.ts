// origin: siso build. Server-only rules for Supplier stock (`supply`, `pair`): who sees, who writes and customer erasure. Never imported by the browser.
import { givenSince, mayManageMatches, twinOf } from './bulk.ts'
import type { ServerHere, ForgetFor, SeesFor, WritesFor, SignedFor, PlainlyFor } from '../base/server-kind.ts'
import { limitsOf, noSupplierPrices } from '../roles/api.ts'
import { MAX_HOLD_PCT, accessOf, canRelease, canReview, decide, feederOf } from './review.ts'
import { readInto, READS } from './lists.ts'
import type { PairStep, supply, Supply } from './kinds.ts'
import { decidesSell, mayAskToSell, sellAskId } from './sell-ask.ts'
import { canSeeStarCosts, redactSupplyStar, validStarEdit } from './star-queue.ts'
import { samePerson } from '../base/line.ts'

export const sees: SeesFor<typeof supply> = {
  supply: (me, _one, { tills }) => tills(me),
  pair: (me, _one, { tills }) => tills(me),
  night: (me, _one, { tills }) => tills(me),
  // Whoever asked sees their own ask, and whoever answers sees all.
  sellAsk: (me, one, { here, tills }) => tills(me) && (one.by === me.id || decidesSell(here, here.one('person', me.id))),
}

export { requests } from './requests.ts'

export const writes: WritesFor<typeof supply> = {
  // "Xin bán" (`sell-ask.ts`): asked by somebody who does not decide, one for a line, with no price; answered by an owner or a deputy who is not the asker, and no agent.
  sellAsk: ({ here, me, was, now }) => {
    if (!now) return 'fixed'
    const you = here.one('person', me.id)
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (!mayAskToSell(here, you)) return 'role'
      return now.id === sellAskId(now.seller, now.code) && now.state === 'open' && !!here.one('row', now.seller) && !!now.code.trim() && !now.row && !now.why && !now.decidedBy && !now.decidedAt && !now.note ? true : 'fixed'
    }
    if (was.state !== 'open' || was.id !== now.id || was.by !== now.by || was.at !== now.at || was.seller !== now.seller || was.code !== now.code || was.name !== now.name) return 'fixed'
    if (me.agent) return 'agent'
    if (!decidesSell(here, you)) return 'role'
    if (!you || (you.access !== 'owner' && samePerson(here.one('person', was.by), you))) return 'owner'
    if (now.state === 'open') return now.row || now.decidedBy || now.decidedAt || now.note ? 'fixed' : true
    if (now.decidedBy !== me.id || typeof now.decidedAt !== 'number') return 'name'
    return now.state === 'refused' ? (now.note?.trim() && !now.row ? true : 'fixed') : now.row ? true : 'fixed'
  },
  supply: ({ me, was, now, same, here }) => {
    if (!now) return was?.originals?.length ? 'fixed' : true
    if (!same(was?.reservations, now.reservations)) return 'server'
    if (!same(now.originals, was?.originals) || !same(now.fileEvent, was?.fileEvent)) return 'server'
    // Nor does it say that a list comes by itself, or that one that looked wrong is right after all.
    if (me.agent && ((now.url && now.url !== was?.url) || (now.daily && !was?.daily) || now.drop !== was?.drop || !same(was?.held, now.held))) return 'open'
    if (was ? was.by !== now.by || was.seller !== now.seller : now.by !== me.id) return was ? 'fixed' : 'name'
    if (now.feedBy !== was?.feedBy && now.feedBy !== me.id) return 'server'
    if (now.acceptFirstPrice !== was?.acceptFirstPrice) return 'server'
    const reviewer = canReview(here, me)
    for (const key of ['priceHoldPct', 'missingHoldPct'] as const) {
      const value = now[key]
      if (was?.[key] !== value && (!reviewer || (value !== undefined && (!Number.isInteger(value) || value < 0 || value > (key === 'priceHoldPct' ? MAX_HOLD_PCT : 100))))) return 'fixed'
    }
    const starGate = validStarEdit(here, me, was, now, same)
    if (starGate !== true) return starGate
    // A new list says no more than its one read does (`signed` below works that out), and nobody has answered anything on it yet.
    if (!was && (now.stopped?.length || now.heldPrices?.some(h => h.status !== 'pending' || h.by !== me.id))) return 'fixed'
    if (!same(now.lines, was?.lines) && new Set(now.lines.map(l => l.code)).size !== now.lines.length) return 'fixed'
    if (was) {
      if (now.currency !== was.currency) return 'fixed'
      const read = now.reads.at(-1)
      const fresh = read && read.by === me.id && !read.wrong && Number.isInteger(read.many) && read.many > 0 && read.many <= now.lines.length && !was.reads.some(r => r.id === read.id)
      if (!fresh) {
        if (!same(now.starMalformed, was.starMalformed)) return 'fixed'
        const pending = new Set(was.heldPrices?.filter(h => h.status === 'pending').map(h => h.id))
        const answers = now.heldPrices?.filter(h => pending.has(h.id) && h.status !== 'pending') ?? []
        if (answers.length) {
          const answer = answers[0]!
          if (!canRelease(here, me) || !same(now, decide(was, answers.map(h => h.id), answer.status === 'accepted', accessOf(here, me), answer.decidedAt!, answer.reason ?? '').next)) return 'fixed'
        } else if (!same(now.heldPrices, was.heldPrices) || !same(now.lines, was.lines) || !same(now.stopped, was.stopped) || !same(now.changes, was.changes) || now.heldPriceCount !== was.heldPriceCount) return 'fixed'
      }
    }
    const invalid = (n?: number) => n !== undefined && (!Number.isSafeInteger(n) || n < 0 || n >= 1e13)
    if (now.lines.some(l => invalid(l.price) || invalid(l.sell)) || now.heldPrices?.some(h => invalid(h.now)) || now.starMalformed?.some(m => invalid(m.price))) return 'fixed'
    const had = new Set(was?.reads.map((one) => one.id))
    return now.reads.every((one) => had.has(one.id) || one.by === me.id) || 'name'
  },
  // Only the server prepares it. A person puts one aside or takes it up again.
  night: ({ here, me, was, now, same }) => {
    if (!was || !now || me.agent) return 'server'
    if (!mayManageMatches(here, me)) return 'role'
    const { later: before = {}, ...had } = was, { later: after = {}, ...has } = now
    return (same(had, has) && Object.entries(after).every(([code, one]) => same(before[code], one) || (one.by === me.id && Math.abs(Date.now() - one.at) < 3_600_000 && was.items.some((item) => item.code === code)))) || 'server'
  },
  pair: ({ here, me, was, now, same, app }) => {
    const appended = now?.steps.slice(was?.steps.length ?? 0) ?? []
    const realMe = here.one('person', me.id)
    const ownAi = here.one('house', 'house')?.ownAi
    const ownAiDeputyBase = !!(app && ownAi?.on && realMe && !realMe.left && !realMe.agent && realMe.access !== 'owner' && realMe.access !== 'guest' && (realMe.roles ?? []).some((id) => ownAi.deputyRoles.includes(id)))
    const ownAiDeputy = ownAiDeputyBase && ownAi?.deputyDirect !== false
    const pureUndo = appended.length > 0 && appended.every(s => !!s.undoes)
    if (appended.some(s=>s.batch || s.undoes) && !mayManageMatches(here, (pureUndo ? ownAiDeputyBase : ownAiDeputy) ? realMe : me)) return 'role'
    // Two codes of one supplier are not both the same thing, so nobody keeps one of them before the other is parted.
    if (now && appended.some((step) => step.to === 'kept' && twinOf(here, now.seller, now.code, step.row))) return 'fixed'
    for (const step of appended) if (step.undoes) {
      const last = was?.steps.at(-1)
      if (!last || last.id!==step.undoes || last.row!==step.row || last.undoes || step.to!=='off' ||
        appended.length!==1 || Date.now()>=last.at+604800000 || (last.by!==me.id && me.access!=='owner')) return 'fixed'
    }
    // What an agent asked for and a person agreed to can be taken back for as long as a person's own press can.
    const mine = (steps: readonly PairStep[]) => steps.every((one) => one.by === me.id && Date.now() - one.at < (me.agent ? 604_800_000 : 3_600_000))
    if (!now) return mine(was!.steps) || 'fixed'
    if (!was) return (now.by === me.id && now.steps.length > 0 && now.steps.every((one) => one.by === me.id)) || 'name'
    if (was.by !== now.by || was.seller !== now.seller || was.code !== now.code) return 'fixed'
    // Nor does it come back onto a thing that another code of the supplier was given since.
    if (now.steps.length < was.steps.length && givenSince(here, now, was.steps.at(-1)!.at)) return 'fixed'
    if (now.steps.length < was.steps.length) return (now.steps.length > 0 && same(was.steps.slice(0, now.steps.length), now.steps) && mine(was.steps.slice(now.steps.length))) || 'fixed'
    return (same(now.steps.slice(0, was.steps.length), was.steps) && now.steps.slice(was.steps.length).every((one) => one.by === me.id)) || 'name'
  },
}

export const forget: ForgetFor<typeof supply> = {
  sellAsk: 'open',
  supply: 'open',
  pair: 'open',
  night: 'open',
}

// Costs of rejected quotes and the last quote of a stopped item are review data.
export const plainly: PlainlyFor<typeof supply> = {
  supply: (_item, some, { here, me }) => {
    if (!some || typeof some !== 'object') return some
    const { reservations, ...publicList } = some as Partial<Supply>
    const showCosts = canSeeStarCosts(here, me)
    if (canRelease(here, me)) return redactSupplyStar(publicList, showCosts) as typeof some
    const { heldPrices: _prices, stopped: _stopped, originals, fileEvent, makes, ...visible } = publicList
    const safeVisible = redactSupplyStar(visible, showCosts)
    if (!me || me.agent || noSupplierPrices(here,limitsOf(here,me))) return safeVisible as typeof some
    return { ...safeVisible, ...(originals ? { originals } : {}), ...(fileEvent ? { fileEvent } : {}), ...(makes ? { makes } : {}) } as typeof some
  },
}

/** What came, with the prices the browser held back put in their place again, measured here once more. */
function read(who: string, was: Supply, now: Supply, here: ServerHere): Supply | undefined {
  const last = now.reads.at(-1)
  if (!last || last.wrong || was.reads.some(r => r.id === last.id) || last.by !== who || !(last.many > 0 && last.many <= now.lines.length) || now.currency !== was.currency) return
  const proposed = new Map(now.heldPrices?.filter(h => h.readId === last.id).map(h => [h.code, h.now]))
  const lines = now.lines.slice(0, last.many).map(l => proposed.has(l.code) ? { ...l, price: proposed.get(l.code)! } : l)
  // A warehouse uploader may have received a copy with costs stripped. Use the actual delivery.
  const held = was.held && !now.held ? was.held : undefined, me = here.one('person', who)
  // Whoever set up the address, or whom an agent works for, brought it in as well: neither answers what is held of it.
  const fed = held ? (held.by === 'server' ? feederOf(was) : held.by) : me?.agent ? me.boss : undefined
  const decision = readInto(was, { lines: held?.lines ?? lines, currency: was.currency, prices: held ? !!held.prices : !!now.prices, odd: [], map: held?.map ?? now.map ?? {}, ...(!held && now.starMalformed?.length ? { malformed: now.starMalformed } : {}) }, { ...last, ...(fed ? { fed } : {}) })
  return { ...decision, read: held ? held.at : decision.read, reads: [...was.reads.map(r => held?.id === r.id ? { ...r, no: true as const } : r), last].slice(-READS) }
}
// Recompute from the authoritative last read, including when the uploader cannot see its prices.
// A concurrent answer can only settle a still-pending id once.
export const signed: SignedFor<typeof supply> = {
  supply: (who, was, given, here) => {
    if (!given || !here) return given
    const feeds = given.url !== was?.url || given.drop !== was?.drop, { feedBy: _said, ...left } = given, feedBy = feeds ? who : was?.feedBy, now: Supply = feedBy ? { ...left, feedBy } : left
    try {
      if (!was) {
        const { heldPrices: _held, heldPriceCount: _count, stopped: _stopped, read: _read, ...first } = now
        return read(who, { ...first, lines: [], reads: [], changes: [] }, now, here) ?? { ...first, lines: now.lines.map(({ price: _price, ...line }) => line), ...(_read === undefined ? {} : { read: _read }) }
      }
      const fresh = read(who, was, now, here)
      if (fresh) return fresh
      const me = here.one('person', who), pending = new Set(was.heldPrices?.filter(h => h.status === 'pending').map(h => h.id))
      const answers = canRelease(here, me) ? now.heldPrices?.filter(h => pending.has(h.id) && (h.status === 'accepted' || h.status === 'kept_old')) ?? [] : []
      const { done, next } = decide(was, answers.map(h => h.id), answers[0]?.status === 'accepted', accessOf(here, me), Date.now(), answers[0]?.reason ?? '')
      return done ? next : now
    } catch {
      // The rule cannot measure it (a code twice, a price that is no number): it comes without a read, or without a price, and `writes` turns the rest away.
      if (was) return { ...now, reads: was.reads }
      const { heldPrices: _held, heldPriceCount: _count, ...bare } = now
      return { ...bare, lines: now.lines.map(({ price: _price, ...line }) => line) }
    }
  },
}
