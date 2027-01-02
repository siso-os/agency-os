// origin: siso build. Server-only sight, write and erasure rules for Goods (Products). Never imported by the browser.
import { seesProductRun, writesProductRun } from './receipt-guard.ts'
import { seesRun, writesRun } from '../prices/records.ts'
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { isOwner } from '../base/line.ts'
import { KEY } from '../doors/keys.ts'
import { limitsOf, mayRival, seesCell } from '../roles/api.ts'
import { permitsSource, writeOffer } from './offers.ts'
import type { goods } from './kind.ts'
import { MOST_BUFFER } from '../goods-stalls/stalls.ts'


export { requests } from './requests.ts'

export const sees: SeesFor<typeof goods> = {
  productRun: seesProductRun,
  priceRun: seesRun,
  factOffer: (me, one, {here, sees}) => {
    const row = here.one('row',one.row)
    return !!row && permitsSource(here,me,one.source) && sees(here,me.id,'row',row) && seesCell(here,limitsOf(here,me),row.table,one.field,row)
  },
  // It names suppliers and every product it touched, also those a role hides.
  factNight: (me, _one, { isOwner }) => isOwner(me),
  // It holds what things cost, word for word: it is for who brought it in and for the owners.
  haul: (me, one, { isOwner }) => one.by === me.id || isOwner(me),
  scan: (me, one, { here, sees: canSee }) => { const paper = here.one(one.of, one.doc); return !!paper && canSee(here, me.id, one.of, paper) },
  rival: (me, one, { tills, here, sees }) => {
    const row = here.one('row', one.row), field = row && here.one('table', row.table)?.sell?.price
    return tills(me) && mayRival(here, me, 'see') && (!one.position || (!!row && !!field && sees(here, me.id, 'row', row) && seesCell(here, limitsOf(here, me), row.table, field, row)))
  },
  // A tag says a price: whoever may not see that column of one of them does not see the paper it stood on.
  tag: (me, one, { here, sees: canSee }) => {
    const limits = limitsOf(here, me)
    return one.lines.every((line) => {
      const row = here.one('row', line.row)
      return row ? canSee(here, me.id, 'row', row) && seesCell(here, limits, one.table, one.price, row) : seesCell(here, limits, one.table, one.price)
    })
  },
  stall: (me, _one, { inside }) => inside(me),
  wait: (me, _one, { tills, customers }) => tills(me) || customers(me),
}

export const writes: WritesFor<typeof goods> = {
  productRun: writesProductRun,
  priceRun: writesRun,
  factOffer: writeOffer,
  // The server writes a night down. An owner takes it back within a week, and nothing else about it changes.
  factNight: ({ me, was, now, only, same }) => {
    if (!now || !was) return 'fixed'
    if (!isOwner(me) || me.agent) return 'role'
    const last = now.backs?.at(-1), had = was.backs ?? [], of = new Set(was.fills.flatMap((one) => one.rows)); for (const one of had) for (const row of one.rows) of.delete(row)
    return (only(was, now, ['backs']) && !!last && last.by === me.id && Date.now() < was.at + 604800000 && same(had, now.backs!.slice(0, -1)) && Array.isArray(last.rows) && last.rows.length > 0 && last.rows.every((row) => of.delete(row))) || 'fixed'
  },
  // What a file did is written down once, and taken back once.
  haul: ({ me, was, now, only, same }) => {
    if (!now || was?.back) return 'fixed'
    if (!was) return (now.by===me.id && !now.back && !now.partial) || 'name'
    if (me.id!==was.by && !isOwner(me)) return 'role'
    if (now.back) return (only(was,now,['back']) && now.back.by===me.id) || 'fixed'
    if (!only(was,now,['partial']) || !Array.isArray(now.partial) || was.source || Date.now()>=was.at+604800000) return 'fixed'
    const last = now.partial.at(-1), available = new Set(was.lines.map(l=>l.row))
    for (const b of was.partial ?? []) for (const row of b.rows) available.delete(row)
    return (!!last && last.by===me.id && same(was.partial ?? [],now.partial.slice(0,-1)) &&
      Array.isArray(last.rows) && last.rows.length>0 && last.rows.every(row=>available.delete(row))) || 'fixed'
  },
  // Everybody adds what they scanned, and nobody touches what another did. Once the paper went on nothing is added.
  scan: ({ me, was, now, same, only }) => {
    if (!now) return 'fixed'
    const mine = (one: { by: string } | undefined) => !one || one.by === me.id, had = was?.scans ?? [], others = (some: typeof had) => some.filter((one) => one.by !== me.id)
    if (!was) return now.id !== `${now.of}.${now.doc}` && now.id !== `${now.of}.${now.doc}.in` ? 'fixed' : (now.by === me.id && !others(now.scans).length && mine(now.done)) || 'name'
    if (!only(was, now, ['scans', 'done'])) return 'fixed'
    if (was.done && !(was.done.by === me.id && !now.done && same(was.scans, now.scans))) return 'fixed'
    return (same(others(had), others(now.scans)) && (same(was.done, now.done) || mine(now.done))) || 'name'
  },
  // What another shop asked is written after what stood there, each by who saw it. Whether it is the same as ours is a person's word.
  rival: ({ me, was, now, same, here }) => {
    // Once the house has closed them: saying a match is right, and keeping a shop's link, is for those who may edit; taking one away is for those who keep them.
    if (!mayRival(here, me, now ? 'edit' : 'keep')) return 'name'
    if (!now) return was!.by === me.id || !me.agent || 'name'
    if (now.said && !same(was?.said, now.said) && (me.agent || now.said.by !== me.id)) return 'name'
    if (!was) return (now.by === me.id && now.seen.every((one) => one.by === me.id)) || 'name'
    if (was.url !== now.url && (!now.seen.at(-1)?.newLink || me.agent || (now.said && same(now.said, was.said)))) return 'fixed'
    if (me.agent && was.said && (was.title !== now.title || was.code !== now.code || was.variant !== now.variant)) return 'fixed'
    if (was.by !== now.by || was.row !== now.row || was.at !== now.at || (me.agent && was.said && !now.said)) return 'fixed'
    const kept = was.seen.filter((one) => now.seen.some((each) => same(each, one))), first = was.seen.length - kept.length
    return (same(was.seen.slice(first), kept) && same(now.seen.slice(0, kept.length), kept) && now.seen.slice(kept.length).every((one) => one.by === me.id) && (first === 0 || now.seen.length >= 60)) || 'fixed'
  },
  // What was printed was printed: nobody changes or takes away the word on it. Only a price a shop asks, never what a thing cost it.
  tag: ({ me, was, now, here }) => {
    if (!now || was) return 'fixed'
    if (me.agent || now.by !== me.id) return 'name'
    const table = here.one('table', now.table), asked = [table?.sell?.price, ...(table?.sell?.channels ?? []).map((one) => one.field)].includes(now.price) && table!.fields.some((one) => one.id === now.price), rows = new Set(now.lines.map((one) => one.row))
    return (!!table && asked && now.price !== table.stock?.cost && Math.abs(now.at - Date.now()) < 3_600_000 && rows.size === now.lines.length && rows.size > 0 && rows.size <= 500
      && now.lines.every((one) => here.one('row', one.row)?.table === table.id && Number.isSafeInteger(one.cents) && one.cents >= 0 && Number.isInteger(one.n) && one.n > 0 && one.n <= 99_999)) || 'fixed'
  },
  // Whoever has its address reads our stock: a person says so, and when it was read is the server's to say.
  stall: ({ me, was, now, same }) =>
    ((was && was.way !== 'feed') || (now && now.way !== 'feed')) && !isOwner(me) ? 'owner' :
    now && (!same(was?.sync, now.sync) || (was && was.way !== now.way) ||
      (now.way !== 'feed' && now.on && (!was?.on || now.keep !== was.keep || now.price !== was.price))) ? 'server' :
    (now && (!KEY.test(now.key) || !Number.isInteger(now.keep) || now.keep < 0 || now.keep > MOST_BUFFER) ? 'fixed' : now && (!same(was?.read, now.read) || !same(was?.went, now.went)) ? 'server' : me.agent && now?.on && (!was?.on || was.key !== now.key) ? 'open' : !now || now.by === me.id || now.by === was?.by || 'name'),
  // Who waits for a thing said yes to that: their name and their yes stay as they were given, and that somebody was told is said by whoever told them.
  wait: ({ me, was, now, same }) =>
    (!now ? 'fixed' : !was ? (now.by !== me.id ? 'name' : now.told || now.off || now.due || !(now.yes > 0) ? 'fixed' : true) : !same([was.thing, was.who, was.yes, was.by, was.at, was.from], [now.thing, now.who, now.yes, now.by, now.at, now.from]) || (was.told && !same(was.told, now.told)) || (now.due && now.due !== was.due) ? 'fixed' : (now.told && !was.told && (now.told.by !== me.id || now.told.how !== 'hand')) || (now.off && !was.off && now.off.by !== me.id) ? 'name' : true),
}

export const forget: ForgetFor<typeof goods> = {
  productRun: 'open',
  priceRun: 'open',
  factOffer: 'open',
  factNight: 'open',
  haul: 'open',
  scan: 'open',
  rival: 'open',
  tag: 'open',
  stall: 'open',
  wait: { via: ['row', 'thread'], fields: '*' },
}
