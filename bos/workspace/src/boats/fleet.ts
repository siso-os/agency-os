// origin: siso build. Read the same facts as Wins. One row with two assignees and
// a thank-you sent to five colleagues are still one piece of paper each.
import { useLayoutEffect, useMemo, useRef } from 'react'
import { goingOf, useAnswering } from '../answering.ts'
import { useBox, useAll, useMe, type Box } from '../base/box.ts'
import { dayIn, hourIn } from '../base/clock.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { to, words } from '../base/words.ts'
import { hrefOn, useNeeds } from '../modules.tsx'
import { workOf } from '../wins/work.ts'
import { finisher, firstDay } from './water.ts'
import type { Start } from './paper.ts'

export const useFleetWords = words(
  {
    leave: 'Days off',
    week: 'A week of work',
    decision: 'Request answered',
    bill: 'Bill reviewed',
    pay: 'Pay run reviewed',
    agreement: 'Agreement reviewed',
    answer: 'Customer answered',
    cover: 'Shift covered',
    thanks: 'Thank you',
    list: 'Checklist finished',
  },
  {
    leave: 'Xin nghỉ',
    week: 'Một tuần làm việc',
    decision: 'Đã trả lời yêu cầu',
    bill: 'Đã xem hoá đơn',
    pay: 'Đã xem bảng lương',
    agreement: 'Đã xem thỏa thuận',
    answer: 'Đã trả lời khách',
    cover: 'Đã làm thay ca',
    thanks: 'Cảm ơn',
    list: 'Đã xong danh sách',
  },
)
export interface Boat {
  key: string
  title: string
  href: string
  who: string
  at: number
  from?: Start
}

export function work(box: Box, t: ReturnType<typeof useFleetWords>, since: string, today: string, zone: string, now: number) {
  const result = new Map<string, Boat>()
  for (const { rule, id, who, at } of workOf(box)) {
    const time = Date.parse(at)
    if (rule === 'thanked' || time > now + 60000 || time < now - 7 * 86400000) continue
    const day = dayIn(time, zone)
    if (day < since || day > today) continue
    let actor = who,
      key = id,
      title = '',
      href = ''
    if (rule === 'finish') {
      const row = id.slice(0, -who.length - 1)
      actor = finisher(box.one('row', row), time, who)
      key = 'task ' + row
      href = hrefOf(box, { of: 'row', id: row })
      title = rowName(box, row)
    } else if (rule === 'list') {
      const round = box.one('round', id)
      if (!round) continue
      title = box.one('list', round.list)?.name || t.list
      href = to('checks', round.list, id.slice(round.list.length + 1))
    } else if (rule === 'answer') {
      const turn = box.one('turn', id)
      if (!turn) continue
      title = t.answer + ' · ' + (box.one('thread', turn.thread)?.who.name ?? '')
      href = to('inbox', turn.thread)
    } else if (rule === 'cover') {
      title = t.cover
      href = to('rota', 'at', id)
    } else if (rule === 'thanks') {
      title = box.one('thanks', id)?.words || t.thanks
      href = to('wins', 'at', id)
    }
    if (title && href && hrefOn(box, href) && !result.has(key)) result.set(key, { key, title, href, who: actor, at: time })
  }
  // Only the decision itself is evidence. A request date is never a fallback.
  // The box and page permission filter both apply. Never put leave reasons,
  // working hours or sums on the water.
  const add = (key: string, who: string | undefined, at: number | undefined, href: string, title = t.decision) => {
    if (!who || !at || at > now + 60000 || at < now - 7 * 86400000) return
    const day = dayIn(at, zone)
    if (day >= since && day <= today && hrefOn(box, href)) result.set(key, { key, who, at, title, href })
  }
  for (const l of box.all('leave')) if (l.state !== 'asked') add(l.id, l.by, l.answeredAt, to('time', 'off'), t.leave)
  for (const w of box.all('week')) if (w.state !== 'sent') add(w.id, w.by, w.at, to('time', 'week', ...w.id.split(' ')), t.week)
  for (const b of box.all('bill')) {
    const answer = b.no ?? b.yes
    if (answer) add(b.id, answer.by, answer.at, to('money', b.id), t.bill)
  }
  for (const p of box.all('payrun')) if (p.said) add(p.id, p.said.by, p.said.at, to('pay', p.id), t.pay)
  for (const c of box.all('saleclaim')) {
    const answer = c.no ?? c.yes
    if (answer) add(c.id, answer.by, answer.at, to('claims', c.id))
  }
  for (const d of box.all('deed')) {
    const href = hrefOf(box, { of: 'deed', id: d.id })
    for (const v of d.yes ?? []) add(v.by === box.me ? d.id : d.id + ' ' + v.by, v.by, v.at, href)
    if (d.said && (d.state === 'done' || d.state === 'no')) add(d.said.by === box.me ? d.id : d.id + ' ' + d.said.by, d.said.by, d.said.at, href)
  }
  for (const a of box.all('accord')) if (a.yes) add('accord ' + a.id, a.yes.by, a.yes.at, to('customers', a.row, 'agreement'), t.agreement)
  for (const b of box.all('buy')) if ((b.night || b.sells) && b.placed) add('night ' + b.id, b.placed.by, b.placed.at, to('buying', b.id))
  for (const p of box.all('priceException')) if (p.forOrder) add('price ' + p.id, p.decidedBy, p.decidedAt, to('orders', p.forOrder))
  for (const t of box.all('treat')) if (t.answer) add(t.id, t.answer.by, t.answer.at, to('quests', 'shop'), t.name)
  for (const c of box.all('case'))
    for (const d of c.trail)
      if (d.did === 'yes' || d.did === 'no')
        add(c.id + ' ' + (d.step && d.attempt != null ? d.step + ' ' + d.attempt : d.id), d.by, d.at, to('flow', c.id), c.name)
  for (const o of box.all('order'))
    for (const [i, step] of o.steps.entries()) {
      const before = o.steps[i - 1]?.to
      if (before && ['confirmed', 'ready', 'over'].includes(step.to)) add('order ' + o.id + ' ' + before, step.by, step.at, to('orders', o.id), o.number)
    }
  for (const o of box.all('offset'))
    for (const [i, s] of o.steps.entries()) {
      const before = o.steps[i - 1]?.to
      if ((before === 'asks' && (s.to === 'done' || s.to === 'no')) || (before === 'undo' && s.to === 'back'))
        add('offset ' + o.id + ' ' + before, s.by, s.at, to('customers', o.row, 'setoff'))
    }
  for (const r of box.all('repeat')) {
    const proposal = r.proposal
    if (proposal?.answer) add('repeat ' + r.id + ' ' + proposal.id, proposal.answer.by, proposal.answer.at, to('repeats', r.id))
  }
  for (const s of box.all('slip'))
    if (s.handed) {
      const answer = s.handed.back ?? s.steps.find((step) => step.to === 'done')
      if (answer) add('count ' + s.id + ' ' + s.handed.at, answer.by, answer.at, to('stock', 'slip', s.id))
    }
  for (const s of box.all('tstatement'))
    for (const step of s.steps) if (step.to === 'settled') add('statement-' + s.id, step.by, step.at, to('talent', 'statements', s.id))
  for (const o of box.all('triOffset'))
    if (o.state !== 'undone') {
      const answer = o.steps.find((s) => s.to === 'done' || s.to === 'no')
      if (answer) add('three ' + o.id, answer.by, answer.at, to('customers', o.customerRow, 'three'))
    }
  for (const b of box.all('booking'))
    if (b.toTalent) {
      const bill = box.one('bill', b.toTalent)
      if (bill && bill.state !== 'void') add('sides-' + b.id, bill.by, bill.at, to('talent', 'dates', b.id))
    }
  for (const p of box.all('pitch')) if (p.said) add(p.id, p.said.by, p.said.at, to('posts', 'at', p.id))
  for (const c of box.all('copy')) if (c.said) add(c.id, c.said.by, c.said.at, to('words', 'check', c.id))
  return result
}
function position(el: Element) {
  const r = el.getBoundingClientRect()
  if (!r.width || r.bottom < 0 || r.top > innerHeight) return
  const label = el.querySelector('a') ?? el,
    style = getComputedStyle(label)
  const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ')
  const indent = label.getBoundingClientRect().left - r.left
  return { font, indent, spacing: style.letterSpacing, x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.min(440, r.width), h: Math.min(84, r.height) }
}

/** Home keeps a yes reversible for six seconds. Only provisional folds live here.
 * After commit, the record itself supplies the date and person on every visit. */
export function useFleet(now: number, zone: string) {
  const box = useBox(),
    me = useMe(),
    t = useFleetWords(),
    needs = useNeeds()
  const rows = useAll('row'),
    tables = useAll('table'),
    rounds = useAll('round'),
    turns = useAll('turn'),
    duties = useAll('duty'),
    thanks = useAll('thanks'),
    leaves = useAll('leave'),
    weeks = useAll('week'),
    bills = useAll('bill'),
    payruns = useAll('payrun'),
    claims = useAll('saleclaim'),
    deeds = useAll('deed'),
    accords = useAll('accord'),
    buys = useAll('buy'),
    prices = useAll('priceException'),
    treats = useAll('treat'),
    cases = useAll('case'),
    orders = useAll('order'),
    offsets = useAll('offset'),
    repeats = useAll('repeat'),
    slips = useAll('slip'),
    statements = useAll('tstatement'),
    three = useAll('triOffset'),
    bookings = useAll('booking'),
    pitches = useAll('pitch'),
    copies = useAll('copy')
  const pending = useRef(new Map<string, Boat>())
  const today = dayIn(now, zone),
    since = firstDay(today, hourIn(now, zone))
  const book = useMemo(
    () => work(box, t, since, today, zone, Date.now()),
    [
      box,
      rows,
      tables,
      rounds,
      turns,
      duties,
      thanks,
      leaves,
      weeks,
      bills,
      payruns,
      claims,
      deeds,
      accords,
      buys,
      prices,
      treats,
      cases,
      orders,
      offsets,
      repeats,
      slips,
      statements,
      three,
      bookings,
      pitches,
      copies,
      me.id,
      since,
      today,
      zone,
      now,
      t.answer,
    ],
  )
  const last = useRef(needs.yours),
    press = useRef<{ href: string; from: Start; at: number } | undefined>(undefined)
  const beat = useAnswering()
  useLayoutEffect(() => {
    const read = (event: Event) => {
      if (!(event.target instanceof Element)) return
      const row = event.target.closest('.ws-home .ws-tick')?.closest('li')
      if (!row) return
      const from = position(row),
        href = row.querySelector('a')?.getAttribute('href')
      if (from && href) press.current = { from, href, at: performance.now() }
    }
    document.addEventListener('click', read, true)
    return () => document.removeEventListener('click', read, true)
  }, [])
  const fleet = useMemo(() => {
    const extra = new Map(pending.current),
      going = goingOf(box)
    for (const [id, boat] of extra) {
      if (boat.who !== me.id || dayIn(boat.at, zone) < since || !going.has(id) || book.has(id)) extra.delete(id)
    }
    for (const [id, say] of going) {
      if ((say !== 'yes' && !box.one('leave', id)) || extra.has(id) || book.has(id)) continue
      const need = last.current.find((n) => n.id === id)
      if (!need) continue
      const row = document.querySelector('.ws-home [data-row="' + CSS.escape(id) + '"]')
      extra.set(id, { key: id, title: need.title, href: need.href, at: Date.now(), who: me.id, from: row ? position(row) : undefined })
    }
    const launch = press.current
    const boats = [...book.values(), ...extra.values()].map((boat) =>
      launch && performance.now() - launch.at < 1200 && launch.href === boat.href ? { ...boat, from: launch.from } : boat,
    )
    return { extra, boats: boats.sort((a, b) => a.at - b.at) }
  }, [book, beat, box, me.id, since, zone])
  useLayoutEffect(() => {
    last.current = needs.yours
    pending.current = fleet.extra
  }, [needs.yours, box, fleet])
  return fleet.boats
}
