// origin: siso build. Server-only sight, write and erase rules for Orders. Never imported by pages.
import type { ForgetFor, PlainlyFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { editsSales, decidedFor, hasSoldEdit, issued, papersOf, salesChannelOf, sellerOf, signDiscount, wrongOrderEdits } from '../order-rules/api.ts'
import { askStop } from '../customers/how.ts'
import { wrongSaid } from '../evening/may.ts'
import { wrongHow } from '../found/heard.ts'
import { KEY } from '../doors/keys.ts'
import { SETS } from '../people/stands.ts'
import { maySeeCost } from '../making/hand.ts'
import { signCredit } from '../trade/credit.ts'
import { priceFor } from '../trade/terms.ts'
import type { orders } from './kinds.ts'
import { wrongProductProposal } from './buy-for-sale.ts'
import { isClosedAt, wrongBuyerFixes } from './buyer-details.ts'
import { wrongEodReport } from './eod-report.ts'
import { wrongPriceException } from './price-exception.ts'
import { wrongReissue } from './reissue.ts'
export { requests } from './requests.ts'


export const sees: SeesFor<typeof orders> = {
  // Orders are for everybody who works here. An agent that may do nothing with money sees neither them nor what was paid.
  order: (me, _one, { tills }) => tills(me),
  // What people wrote on an evening live holds names and numbers, and says what was sold: as orders are.
  evening: (me, _one, { tills }) => tills(me),
  // A seller sees their own price-tier exception requests; owners and deputies see all.
  priceException: (me, one, { here, tills, ofRow }) =>
    tills(me) && (!one.row || ofRow(here, me, one.row)) && (isDeputyOrOwner(here, me) || one.seller === me.id || one.by === me.id),
  // A seller sees their own on-the-spot new-product proposals; owners and deputies see all.
  productProposal: (me, one, { here, tills }) => tills(me) && (isDeputyOrOwner(here, me) || one.by === me.id),
  // A seller sees their own end-of-day handover report; owners see all sellers.
  eodReport: (me, one, { tills, isOwner }) => tills(me) && (isOwner(me) || one.seller === me.id || one.by === me.id),
}

export const writes: WritesFor<typeof orders> = {
  // Every step and every return is written down in the name of whoever made it. What may follow what, `refused` knows (orders/say.ts).
  order: ({ here, me, was, now, same }) => {
    if (was?.einvoice !== now?.einvoice) {
      if (was?.einvoice || !now || !was || was.state !== 'over' || !editsSales(here.one('house', 'house')) ||
        typeof now.einvoice !== 'string' || !now.einvoice.trim() || now.einvoice.length > 100 ||
        !same(now, { ...was, einvoice: now.einvoice })) return 'fixed'
      if (me.agent) return 'agent'
    }
    if (now && was?.unled !== now.unled) return 'fixed'
    if (now && was?.supplied !== now.supplied) return 'server'
    if (!same(was?.supplierBuys, now?.supplierBuys) || !same(was?.supplierReview, now?.supplierReview) || !same(was?.supplierPicks, now?.supplierPicks)) return 'server'
    if (was?.drawer && was.state === 'draft') {
      if (was.by !== me.id || !now) return 'fixed'
      if (now.claim && now.claim !== was.claim) {
        if (was.claim || now.state !== 'draft' || was.parked !== now.parked) return 'fixed'
        const lines = was.lines.map(line => !line.stock ? line : { ...line, price: here.one('piece', line.pieces?.[0])?.own?.cents ?? priceFor(here, was.row, line.stock) })
        const claimed = { ...now, ...(was.channel && !now.channel ? { channel: was.channel } : {}), ...(was.seller && !now.seller ? { seller: was.seller } : {}) }
        if (!same({ ...was, lines, claim: now.claim }, claimed) || lines.some(line => line.price === undefined || here.one('row', line.stock)?.bin)) return 'fixed'
      }
    } else if (now?.claim && now.claim !== was?.claim) return 'fixed'
    if (!now) return true
    if (!same(was?.came, now.came) || !same(was?.saw, now.saw)) return 'server'
    if (was?.placed && (was.placed.buyerFee !== now.placed?.buyerFee || was.placed.pay !== now.placed?.pay)) return 'fixed'
    if (was?.thread && was.thread !== now.thread) return 'fixed'
    const how = wrongHow(was, now, me.id); if (how) return how
    const stop = askStop(here, me, was, now); if (stop) return stop
    const reissue = wrongReissue(here, was, now); if (reissue) return reissue
    const buyerFix = wrongBuyerFixes(was, now, me.id); if (buyerFix) return buyerFix
    if (was && was.state === 'over' && was.number !== now.number) return 'fixed'
    // The papers of a sale are only looked up when a sale or its history really changes: a plain save reads no whole list.
    if (!same(was?.edits, now.edits) || (was?.state === 'over' && hasSoldEdit(was, now))) {
      const locked = !!was && (!!was.einvoice || papersOf(here, was.id).some(issued))
      const overAt = was?.steps.findLast(step => step.to === 'over')?.at
      if (was?.state === 'over' && !locked && (isClosedAt(here, was.at) || (overAt !== undefined && isClosedAt(here, overAt)))) return 'fixed'
      const soldEdit = wrongOrderEdits(was, now, me.id, editsSales(here.one('house', 'house')) && !locked); if (soldEdit) return soldEdit
    }
    if (now.web && !same(was?.web, now.web)) {
      if (me.agent) return 'open'
      if (now.web.by !== me.id || !KEY.test(now.web.key)) return 'fixed'
    }
    if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
    const mine = (had: { by: string; id: string }[], has: { by: string; id: string }[]) =>
      has.every((one) => one.by === me.id || had.some((each) => each.id === one.id))
    return (mine(was?.steps ?? [], now.steps) && mine(was?.back ?? [], now.back ?? [])) || 'name'
  },
  // What was written that evening stays as it was written, and so does what it came to and the thing it was about.
  evening: ({ me, was, now, here, same }) =>
    (!now
      ? !was!.said.length || 'fixed'
      : !was
        ? now.by === me.id || 'name'
        : !(was.by === now.by && was.at === now.at && was.said.every((one) => same(now.said.find((each) => each.id === one.id), one)) && was.shows.every((one) => !was.said.some((each) => each.got?.some((got) => got.show === one.id)) || now.shows.some((each) => each.id === one.id && each.code === one.code && each.good === one.good)))
          ? 'fixed'
          : wrongSaid(here, was, now) ?? true),
  priceException: ({ here, me, was, now }) => wrongPriceException(here, me, was, now) ?? true,
  productProposal: ({ here, me, was, now }) => wrongProductProposal(here, me, was, now) ?? true,
  eodReport: ({ me, was, now }) => wrongEodReport(me, was, now) ?? true,
}

/** The lowest price of a product gives its cost away. Whoever may not see that reads who let the sale go under it, and why. */
export const plainly: PlainlyFor<typeof orders> = {
  order: (item, some, { here, who }) => {
    if (!some || typeof some !== 'object') return some
    const seesCost = maySeeCost({ one: (of, id) => here.one(of, id), all: (of) => here.all(of), me: who })
    if (seesCost) return some
    const out = { ...some } as Record<string, unknown>
    if (item.marginLog && 'marginLog' in out) out.marginLog = item.marginLog.map((one) => ({ ...one, lines: one.lines.map(({ floor: _, ...line }) => line) }))
    if (Array.isArray(out.lines)) out.lines = out.lines.map((line) => (line && typeof line === 'object' && 'cost' in line ? (({ cost: _, ...rest }) => rest)(line as Record<string, unknown>) : line))
    if ('unknownCostLog' in out) delete out.unknownCostLog
    return out as typeof some
  },
}

export const signed: SignedFor<typeof orders> = {
  // What nobody but the server writes on a thing that is somebody's to write (`people/stands.ts`), plus normalized sales channel, sub-source and seller.
  order: (who, was, now, here) => {
    if (!now || !here) return now
    const stamped = signCredit(here, who, was, signDiscount(here, who, was, SETS.order(here, was, was ? decidedFor(was, now) : now, Date.now())))
    const channel = salesChannelOf(stamped)
    const subSource = stamped.subSource?.trim()
    const seller = sellerOf(stamped)
    return {
      ...stamped,
      channel,
      ...(subSource ? { subSource } : {}),
      seller,
    }
  },
}

export const forget: ForgetFor<typeof orders> = {
  order: { via: ['row', 'thread', 'thread:placed.thread'], fields: ['who', 'place', 'to.name', 'to.phone', 'placed.phone', 'placed.email', 'placed.to', 'note', 'buyerFixes.was', 'buyerFixes.why', 'edits.why', 'edits.was.who', 'edits.now.who', 'edits.was.note', 'edits.now.note', 'supplierReview.customer', 'quote.reviews.customer', 'quote.took.name', 'company.name', 'company.yes.name', 'asked.words', 'asked.photos', 'asked.reply.words', 'asked.show.why', 'lines.note', 'saw.lines.note', 'quote.versions.lines.note', 'quote.why', 'quote.title', 'steps.why', 'back.why', 'creditOverride.reason', 'discountLog.reason', 'marginLog.reason', 'unknownCostLog.note', 'quote.reviews.why', 'discountReason', 'quote.versions.discountReason', 'passed.why', 'market.said'] },
  evening: 'open',
  priceException: { via: ['row', 'order', 'order:forOrder'], fields: ['who', 'note', 'reason'] },
  productProposal: 'open',
  eodReport: 'open',
}
