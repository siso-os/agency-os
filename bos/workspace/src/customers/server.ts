// origin: siso build. Server-only sight, write, signing and erasure rules for Customers. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { validPlan } from './tiers.ts'
import { isDay } from '../fields/comes.ts'
import { dayKey } from '../fields/values.ts'
import { isTold } from './stage.ts'
import { SETS } from '../people/stands.ts'
import { blind, limitsOf } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { currentPage, keyValue, contactIndex } from './identity.ts'
import type { customers } from './kinds.ts'
import { wrongTriOffset } from './tri-offset.ts'

const text = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')

export const sees: SeesFor<typeof customers> = {
  tierPlan: (me, _one, { customers }) => customers(me),
  memberTier: (me, one, { customers, tills, here, ofRow }) => customers(me) && tills(me) && !!here.one('row', one.id) && ofRow(here, me, one.id),
  contactKey: (me, one, { here, customers, ofRow }) => {
    const id = currentPage(here, one.row), row = here.one('row', id)
    if (!row || !customers(me) || !ofRow(here, me, row.id) || !ofRow(here, me, one.row)) return false
    const hidden = blind(here, limitsOf(here, me), row.table, row)
    return !here.one('table', row.table)?.fields.some(f => (f.type === 'phone' || f.type === 'email') && hidden?.has(f.id))
  },
  // What was agreed with a customer is for whoever sees that customer and may see money; what they owe set against what we owe, for whoever keeps the books of both.
  buyer: (me, one, { here, tills, ofRow }) => tills(me) && ofRow(here, me, one.id),
  accord: (me, one, { here, tills, ofRow }) => tills(me) && ofRow(here, me, one.row),
  offset: (me, one, { here, tills, ofRow }) => tills(me) && ofRow(here, me, one.row) && ofRow(here, me, one.seller),
  triOffset: (me, one, { here, tills, books, ofRow }) =>
    tills(me) && books(here, me) && ofRow(here, me, one.customerRow) && ofRow(here, me, one.supplierRow),
  call: (me, one, { here, customers: mayCustomers, ofRow, sees }) => {
    if (!mayCustomers(me)) return false
    const thread = here.one('thread', one.to)
    return ofRow(here, me, one.to) && (!thread || (sees(here, me.id, 'thread', thread) && (!thread.row || ofRow(here, me, thread.row))))
  },
  coupon: (me, one, { here, tills, ofRow }) => tills(me) && (!one.row || ofRow(here, me, one.row)),
}

export { requests } from './requests.ts'

export const writes: WritesFor<typeof customers> = {
  tierPlan: ({ me, now, here, isOwner }) => !isOwner(me) ? 'owner' : !now || (now.by === me.id && now.currency === here.one('house', 'house')?.currency && validPlan(now)) ? true : 'unfit',
  memberTier: () => 'server',
  contactKey: ({ me, here, was, now }) => {
    const row = here.one('row', currentPage(here, (was ?? now)!.row))
    if (!row || !limitsOf(here, me).every(({ roles }) => roles.some(role => tableLot(role, row.table).change))) return 'role'
    if (!now) return true
    if (was || now.by !== me.id || row.id !== now.row || !['manual', 'integration'].includes(now.source)) return 'fixed'
    if (!now.value || keyValue(here, now.kind, now.value) !== now.value) return 'unfit'
    return contactIndex(here).find(now.kind, now.value).length ? 'alike' : true
  },
  // Who gets which price is an owner's to say, and which code is theirs stays. What a customer put their name to, only the server writes: it saw them do it.
  buyer: ({ me, was, now, isOwner, same }) =>
    (!now ? 'fixed' : was ? (was.by !== now.by || was.at !== now.at || (!!was.code && was.code !== now.code) ? 'fixed' : (was.group !== now.group || !same(was.partner, now.partner)) && !isOwner(me) ? 'owner' : was.seller !== now.seller && me.agent ? 'agent' : true) : now.by !== me.id ? 'name' : (now.group || now.partner) && !isOwner(me) ? 'owner' : true),
  accord: ({ me, was, now, isOwner, same }) =>
    (!now ? was!.state === 'draft' || 'fixed' : was ? was.by !== now.by || was.at !== now.at || was.number !== now.number : now.by !== me.id) ? (was ? 'fixed' : 'name') : !now ? true : !same(was?.signed, now.signed) || (now.state === 'signed' && was?.state !== 'signed') ? 'server' : now.yes && !same(was?.yes, now.yes) && (now.yes.by !== me.id || !isOwner(me)) ? 'owner' : now.off && !same(was?.off, now.off) && now.off.by !== me.id ? 'name' : me.agent && now.state !== 'draft' && now.state !== 'asks' ? 'agent' : true,
  offset: ({ me, was, now }) =>
    (!now ? 'fixed' : now.steps.slice(was?.steps.length ?? 0).some((one) => one.by !== me.id) || (!was && now.by !== me.id) ? 'name' : me.agent && now.state !== 'asks' ? 'agent' : true),
  triOffset: ({ me, was, now, here }) => wrongTriOffset(here, me, was, now) ?? true,
  call: ({ me, was, now, here, sees, only }) => {
    if (!now) {
      if (was!.by !== me.id) return 'name'
      return Date.now() - was!.at < 60_000 ? true : 'fixed'
    }
    const row = here.one('row', now.to)
    if (row && !sees(here, me.id, 'row', row)) return 'gone'
    if (was) {
      if (was.by !== now.by || !was.word || !was.again || was.off || !only(was, now, ['off'])) return 'fixed'
      if (!now.off || typeof now.off !== 'object') return 'fixed'
      if (now.off.by !== me.id) return 'name'
      if (typeof now.off.why !== 'string' || !now.off.why.trim() || typeof now.off.at !== 'number') return 'unfilled'
      return true
    }
    if (now.by !== me.id) return 'name'
    if (now.off !== undefined) return 'fixed'
    if (now.stage !== undefined && (typeof now.stage !== 'string' || !isTold(now.stage))) return 'unfit'
    if (now.stage === 'talking/back' && !now.again) return 'unfilled'
    if (now.again !== undefined && (typeof now.again !== 'string' || !isDay(now.again) || now.again < dayKey(Date.now()))) return 'unfit'
    return true
  },
  coupon: ({ me, was, now, isOwner, same }) =>
    !now ? 'fixed' : !was
      ? (now.by !== me.id ? 'name' : now.state !== 'new' || !!now.usedOn || !!now.usedAt ? 'fixed' : now.points === 0 && !isOwner(me) ? 'owner' : true)
      : (was.code !== now.code || was.row !== now.row || was.gift !== now.gift || was.name !== now.name || !same(was.off, now.off) || was.most !== now.most || was.least !== now.least || was.points !== now.points || was.until !== now.until || was.by !== now.by || was.at !== now.at || was.state !== 'new') ? 'fixed' : true,
}

export const signed: SignedFor<typeof customers> = {
  buyer: (_who, was, now, here) => (now && here ? SETS.buyer(here, was, now, Date.now()) : now),
}

export const forget: ForgetFor<typeof customers> = {
  tierPlan: 'open',
  memberTier: { via: ['row:id'], fields: '*' },
  contactKey: { via: ['row'], fields: '*' },
  buyer: { via: ['row:id'], fields: ['places', 'people', 'firm', 'page', 'sent.words', 'partner.asked', 'partner.tax', 'partner.payout', 'partner.board.alias', 'partner.notices.text', 'partner.refused.reason'] },
  accord: { via: ['row'], fields: ['who', 'note', 'signed.name', 'signed.from', 'signed.drawn', 'off.why'] },
  offset: { via: ['row'], fields: ['who', 'why', 'steps.why'] },
  triOffset: { via: ['row:customerRow'], fields: ['customerName', 'why', 'steps.why'] },
  call: { via: ['contact:to'], fields: '*' },
  coupon: { via: ['row'], fields: ['why'] },
}
