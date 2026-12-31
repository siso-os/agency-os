// Sits our own engine down in front of the exam (`booking.json`): builds the week of a case, asks its question, and says what was wrong.
import { readFileSync } from 'node:fs'
import { bare } from '../../workspace/src/bare.ts'
import { Box } from '../../workspace/src/base/box.ts'
import { memorySource } from '../../workspace/src/base/browser.ts'
import type { Offer, Visit } from '../../workspace/src/base/model.ts'
import { DAY, HOUR, MINUTE, fromWall, wall, wallOf } from '../../workspace/src/calendar/times.ts'
import * as booking from '../../workspace/src/booking/book.ts'
import * as free from '../../workspace/src/booking/free.ts'
import { newOffer } from '../../workspace/src/outside/sites.ts'

interface Booked { at: string; min: number; who?: string; book?: string; state?: Visit['state']; n?: number; off?: number; made?: number; other?: Partial<Offer>; says?: string; every?: string; all?: boolean }
type Work = { days: number[]; from: string; until: string }
export interface Case {
  id: string; from: 'house' | 'cal' | 'ours'; name: string; week: Work & { zone: string; other?: Record<string, { from: string; until: string } | null> }
  offer: Partial<Offer>; people?: (string | { id: string; zone?: string; work?: Work })[]; rooms?: string[]; off?: { who: string; from: string; until: string; state?: string }[]; booked?: Booked[]; busy?: Booked[]; now: string
  ask?: { day?: string; days?: number; at0?: string; hours?: number; at?: string; who?: string; read?: string; move?: number; run?: number }
  times?: string[]; utc?: string[]; many?: number; first?: string; last?: string; sorted?: boolean; free?: boolean; who?: string; whos?: Record<string, string>; book?: string; left?: number
  tries?: { at: string; ok: boolean }[]; fill?: { many: number }; shared?: { least: number; most: number }; run?: boolean[]; runUtc?: string[] }
export const exam = JSON.parse(readFileSync(new URL('./booking.json', import.meta.url), 'utf8')) as { cases: Case[] }

const clock = (at: number, zone: string) => new Date(wall(at, zone)).toISOString().slice(11, 16)
/** What is wrong with our answer; nothing when it is right. */
export function sit(one: Case): string[] {
  const { zone } = one.week, moment = (said: string) => (said.endsWith('Z') ? Date.parse(said) : fromWall(Date.parse(`${said}:00Z`), zone)), now = moment(one.now), wrong: string[] = []
  const said = (what: string, got: unknown, right: unknown) => { if (right !== undefined && JSON.stringify(got) !== JSON.stringify(right)) wrong.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(right)}`) }
  const people = (one.people ?? ['ann']).map((each) => (typeof each === 'string' ? { id: each } : each)), held = bare({ name: 'Quay' }, { id: 'boss', name: 'Boss' }), first = held.person![0]!
  const box = new Box(memorySource(), { ...held, person: [first, ...people.map((each) => ({ ...first, name: each.id, email: `${each.id}@quay.test`, ...each }))] }), house = box.one('house', 'house')!, { zone: _zone, ...hours } = one.week
  box.put('house', { ...house, zone, hours: { ...hours, soon: 60 } } as never)
  for (const id of one.rooms ?? []) box.put('row', { id, table: 'rooms', order: 1, values: {}, by: 'boss', at: 1, made: 1 })
  const offer = newOffer(box, { id: 'it', name: 'It', on: true, soon: 0, ahead: 365, who: people.map((each) => each.id), books: one.rooms ?? [], ...one.offer }); box.put('offer', offer)
  for (const [n, off] of (one.off ?? []).entries()) box.put('leave', { id: `off${n}`, kind: 'holiday', state: 'yes', at: 1, ...off } as never)
  const lay = (each: Booked, id: string, visits: boolean) => {
    const start = moment(each.at), end = start + each.min * MINUTE, who = each.who ?? (people.length ? people[0]!.id : undefined), gone = each.state === 'off' || each.state === 'no', many = each.n ?? 1
    if (!gone) box.put('day', { id, title: id, start, end, people: who ? [who] : [], tone: 'info', by: 'boss', ...(each.all ? { all: true } : {}), ...(each.book ? { books: [each.book] } : {}), ...(each.says ? { says: { [who!]: each.says } } : {}), ...(each.every ? { repeat: { every: each.every } } : {}) } as never)
    if (!visits) return
    if (each.other) box.put('offer', newOffer(box, { id: `of-${id}`, name: id, on: true, who: [who!], ...each.other }))
    for (let n = 0; n < many; n++) box.put('visit', { id: `v-${id}-${n}`, key: `${id}-${n}`, offer: each.other ? `of-${id}` : 'it', day: id, thread: 't', name: `${n}`, start, end, zone, state: n < (each.off ?? 0) ? 'off' : each.state ?? 'yes', at: now - 10 * DAY + (each.made ?? 0) * HOUR, ...(who ? { who } : {}), ...(each.book ? { book: each.book } : {}) })
  }
  one.booked?.forEach((each, n) => lay(each, `b${n}`, true)); one.busy?.forEach((each, n) => lay(each, `d${n}`, false))
  const take = (at: number, n: number) => booking.book(box, offer, { name: `N${n}`, phone: `4477009${10000 + n}`, at, zone }, now)
  if (one.tries) said('tries', one.tries.map((each, n) => 'visit' in take(moment(each.at), n)), one.tries.map((each) => each.ok))
  if (one.fill) {
    for (let n = 0, day = now; n < one.fill.many && day < now + 90 * DAY; day += DAY) for (const slot of free.timesFor(box, offer, day, day + DAY, { now }).filter((_, at) => at % 2 === 0)) if (n < one.fill.many) take(slot.at, n++)
    const each = people.map(({ id }) => box.all('visit').filter((visit) => visit.who === id).length)
    if (each.reduce((sum, many) => sum + many, 0) !== one.fill.many || each.some((many) => many < one.shared!.least || many > one.shared!.most)) wrong.push(`shared: ${each.join(', ')}`)
  }
  const { ask } = one; if (!ask) return wrong
  const asked = { now, ...(ask.who ? { who: ask.who } : {}), ...(ask.move === undefined ? {} : { not: `v-b${ask.move}-0` }) }
  if (ask.run) {
    const runs = (free as unknown as { runOf?: (box: Box, offer: Offer, at: number, many: number, asked: free.Asked) => { at: number; slot?: free.Slot }[] }).runOf
    if (!runs) return ['a visit that comes back: not there']
    const all = runs(box, offer, moment(ask.at!), ask.run, asked); said('run', all.map((each) => !!each.slot), one.run); said('run at', all.map((each) => new Date(each.at).toISOString().replace(':00.000', '')), one.runUtc); return wrong
  }
  if (ask.at) { const at = moment(ask.at), slot = free.slotAt(box, offer, at, asked); said('free', !!slot && slot.at === at, one.free); said('who', slot?.who, one.who); said('book', slot?.book, one.book); said('left', slot?.left, one.left); return wrong }
  const from = ask.at0 ? moment(ask.at0) : fromWall(wallOf(ask.day!), zone), until = ask.at0 ? from + ask.hours! * HOUR : fromWall(wallOf(ask.day!) + (ask.days ?? 1) * DAY, zone), slots = free.timesFor(box, offer, from, until, asked), read = slots.map((each) => clock(each.at, ask.read ?? zone))
  said('times', read, one.times); said('utc', slots.map((each) => clock(each.at, 'UTC')), one.utc); said('many', slots.length, one.many); said('first', read[0], one.first); said('last', read.at(-1), one.last)
  for (const [at, who] of Object.entries(one.whos ?? {})) said(`who at ${at}`, slots[read.indexOf(at)]?.who, who)
  if (slots.some((each, n) => n > 0 && each.at <= slots[n - 1]!.at)) wrong.push('not in the order of the clock, or one twice')
  return wrong
}
