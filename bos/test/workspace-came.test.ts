// What brought somebody: the words of an address, the cookie, the short link, and which of them an order is put down to.
import { describe, expect, it } from 'vitest'
import type { Advert, Came, Held, House, Kind, Order, Route, Row, Table, Thread } from '../workspace/src/base/model.ts'
import { broughtBy, sellersBy, shared, VIEWS, type Asked } from '../workspace/src/came/brought.ts'
import { codeIn, isMachine, newCode, pathOf, ROUTE, tapped, tapsIn, touchFrom, wrongRoute } from '../workspace/src/came/route.ts'
import { channelIn, sourcesOf } from '../workspace/src/came/source.ts'
import { bothOf, cameAgain, isPersonal, readCame, REMEMBERS, touchIn, writeCame } from '../workspace/src/came/touch.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import type { World } from '../workspace/src/base/line.ts'

const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })

const DAY = 86_400_000, NOW = new Date('2026-06-20T12:00').getTime(), by = { by: 'ann', at: NOW - 90 * DAY }, search = (said: string) => new URLSearchParams(said)

describe('the words of an address', () => {
  it('reads the known words and nothing else', () => {
    expect(touchIn(search('utm_source=tiktok&utm_campaign=Sale&ttclid=E.C&ad_id=17999&tel=0912345678&email=a%40b.example'), NOW)).toEqual({ at: NOW, net: 'tiktok', source: 'tiktok', campaign: 'Sale', ad: '17999' })
    expect(touchIn(search('page=2'), NOW)).toBeUndefined()
    expect(touchIn(search('gclid=abc'), NOW)).toEqual({ at: NOW, net: 'google' })
    expect(touchIn(search('utm_source=newsletter'), NOW)).toEqual({ at: NOW, source: 'newsletter' })
  })
  it.each(['write to kim@example.com', '0912 345 678', '+84912345678', '84-912-345-678', '0084 900 000 123', '09 00 00 01 23', '0 9 0 0 0 0 0 1 2 3', '0900_000_123', '(090) 000 0123', '0900/000/123', 'kim%2540example.com', '０９０００００１２３', 'kim＠example.com', '0900\u200b000\u200b123', '0900–000–123', '+1-555-0123', '%2530900000123'])('drops %s and keeps the rest', (said) => {
    expect(isPersonal(said)).toBe(true)
    expect(touchIn(new URLSearchParams({ utm_source: 'facebook', utm_content: said, ad_id: '120210987654321098' }), NOW)).toEqual({ at: NOW, net: 'facebook', source: 'facebook', ad: '120210987654321098' })
  })
  it.each(['Summer 2026-12-24', '120210987654321098', '20% off', 'spring_30_09', '2026.06.20 v3'])('keeps %s', (said) => expect(isPersonal(said)).toBe(false))
  it('is empty when all of it says who they are', () => expect(touchIn(new URLSearchParams({ utm_content: '0912345678' }), NOW)).toBeUndefined())
})

describe('the first time and the last', () => {
  const a = { at: 1, source: 'a' }, b = { at: 2, source: 'b' }, c = { at: 3, source: 'c' }
  it('keeps the first and moves the last', () => {
    expect(cameAgain(cameAgain(cameAgain(undefined, a), b), c)).toEqual({ first: a, last: c })
    expect(cameAgain({ first: a, last: c }, b)).toEqual({ first: a, last: c })
    expect(cameAgain({ first: a }, undefined)).toEqual({ first: a })
    expect(bothOf([{ first: c }, undefined, { first: a, last: b }])).toEqual({ first: a, last: c })
  })
  it('goes into a cookie and comes back the same', () => {
    const came: Came = { first: { at: NOW - DAY, net: 'facebook', campaign: 'Mùa hè' }, last: { at: NOW, route: 'r1' } }, said = writeCame(came)
    expect(said).toMatch(/^[\w-]+$/); expect(readCame(said, NOW)).toEqual(came)
  })
  it('believes nothing it cannot read', () => {
    const forged = (what: unknown) => btoa(JSON.stringify(what))
    for (const bad of ['', 'x', '%%%', 'a'.repeat(5000), forged({}), forged([1, 2, 3]), forged([{ a: NOW + DAY, s: 'later' }]), forged([{ a: NOW - REMEMBERS - 1, s: 'old' }]), forged([{ a: NOW }]), forged([{ a: NOW, s: 'kim@example.com' }]), forged([null, 7])]) expect(readCame(bad, NOW)).toBeUndefined()
    expect(readCame(forged([{ a: NOW, n: 'evil', s: 'ok', x: 'more' }]), NOW)).toEqual({ first: { at: NOW, source: 'ok' } })
  })
})

describe('a short link', () => {
  const link = (more: Partial<Route> = {}): Route => ({ ...by, id: 'r', code: 'abcdefg', name: 'Window', to: '/s', for: 'window', ...more })
  it('makes a code that can be read off a poster', () => { for (let n = 0; n < 200; n++) expect(newCode()).toMatch(ROUTE) })
  it('leads to a page of ours and nowhere else', () => {
    for (const to of ['/s', '/s/tea?size=2', '/o/abc', 'chat']) expect(wrongRoute(link({ to }))).toBeUndefined()
    for (const to of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', '/api/box', '/s/../api/x', '/s/%2e%2e/api', '/settings', '/shop', '/s\nx', '/s/%']) expect(wrongRoute(link({ to })), to).toMatch(/^(to|far)$/)
    expect(wrongRoute(link({ name: ' ' }))).toBe('name'); expect(wrongRoute(link({ code: 'ABC' }))).toBe('code'); expect(wrongRoute(link(), [link({ id: 'z' })], 'r')).toBe('twice')
  })
  it('takes a whole address only of this very house', () => {
    const house = ['shop.example']
    expect(pathOf('https://shop.example/s/tea?a=1#x', house)).toBe('/s/tea?a=1')
    for (const bad of ['https://shop.example.evil.example/s', 'https://kim@shop.example/s', 'http://shop.example/s', 'https://shop.example:8443/s']) expect(pathOf(bad, house), bad).toBeUndefined()
  })
  it('counts by day and folds what is old into its month', () => {
    let taps = tapped(undefined, '2026-01-30', 2, '2026-01-01'); taps = tapped(taps, '2026-01-31', 1, '2026-01-01'); taps = tapped(taps, '2026-06-20', 4, '2026-02-20')
    expect(taps).toEqual({ '2026-01': 3, '2026-06-20': 4 }); expect(tapsIn({ taps })).toBe(7); expect(tapsIn({ taps }, '2026-06-01', '2026-06-30')).toBe(4)
  })
  it('does not count machines', () => { for (const one of ['facebookexternalhit/1.1', 'WhatsApp/2.23', 'curl/8', '', null, 'Googlebot/2.1']) expect(isMachine(one)).toBe(true); expect(isMachine('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1')).toBe(false) })
  it('finds its code in the first words of a chat, and reads what WhatsApp says beside them', () => {
    expect(codeIn('Hi, I saw it (ABCDEFG)', [link()])?.id).toBe('r'); expect(codeIn('Hi abcdefg', [link()])).toBeUndefined(); expect(codeIn('Hi (zzzzzzz)', [link()])).toBeUndefined()
    expect(touchFrom({ source_id: '120210987654321098', source_type: 'ad', headline: 'Two for one', source_url: 'https://www.instagram.com/p/x' }, NOW)).toEqual({ at: NOW, net: 'instagram', medium: 'ad', ad: '120210987654321098', title: 'Two for one' })
    expect(touchFrom(undefined, NOW)).toBeUndefined(); expect(touchFrom({ headline: 'Call 0912345678' }, NOW)).toBeUndefined()
  })
})

const advert = (id: string, name: string, more: Partial<Advert> = {}): Advert => ({ ...by, id, net: 'facebook', name, currency: 'USD', days: [], ...more })
const order = (id: string, more: Partial<Order> = {}, lines: [string | undefined, number, number][] = [['tea', 1, 1000]]): Order => ({ id, number: id, who: 'Alder', by: 'ann', at: NOW, currency: 'USD', state: 'over', lines: lines.map(([stock, count, price], n) => ({ id: `l${n}`, words: stock ?? 'Work', count, price, tax: '0', ...(stock ? { stock } : {}) })), steps: [{ id: 's', to: 'over', by: 'ann', at: NOW }], ...more }) as unknown as Order
const from = (held: Held, one: Order, counts?: 'first' | 'last') => sourcesOf(world(held), counts).of(one), t = (days: number, more: object) => ({ at: NOW - days * DAY, ...more })

describe('where an order came from', () => {
  const route: Route = { ...by, id: 'r1', code: 'abcdefg', name: 'Leaflet', to: '/s', for: 'paper', advert: 'ad1' }, held: Held = { advert: [advert('ad1', 'Summer'), advert('ad2', 'Tea', { ads: ['17999'] }), advert('ad3', 'Tea', { net: 'google' })], route: [route] }
  it('goes down the steps: link, number of the advert, name of the campaign, network, nobody', () => {
    expect(from(held, order('o', { came: { first: t(1, { route: 'r1' }) } }))).toMatchObject({ how: 'known', advert: 'ad1', route: 'r1' })
    expect(from(held, order('o', { came: { first: t(1, { ad: '17999', campaign: 'Summer' }) } }))).toMatchObject({ advert: 'ad2' })
    expect(from(held, order('o', { came: { first: t(1, { campaign: ' tea ', net: 'google' }) } }))).toMatchObject({ advert: 'ad3' })
    const two = from(held, order('o', { came: { first: t(1, { campaign: 'Tea' }) } })); expect(two.advert).toBeUndefined(); expect(two.campaign).toBe('Tea')
    expect(from(held, order('o', { came: { first: t(1, { net: 'tiktok' }) } }))).toMatchObject({ how: 'known', net: 'tiktok' })
    expect(from(held, order('o'))).toEqual({ how: 'none' })
  })
  it('counts the last time or the first, thirty days and no more, never one after the order', () => {
    const came = { first: t(20, { route: 'r1' }), last: t(2, { ad: '17999' }) }
    expect(from(held, order('o', { came })).advert).toBe('ad2'); expect(from(held, order('o', { came }), 'first').advert).toBe('ad1')
    expect(from(held, order('o', { came: { first: t(31, { route: 'r1' }) } })).how).toBe('none'); expect(from(held, order('o', { came: { first: t(-1, { route: 'r1' }) } })).how).toBe('none')
  })
  it('puts the word of a person first, and lets a link that agrees say which one', () => {
    const came = { first: t(1, { ad: '17999' }) }
    expect(from(held, order('o', { came, heard: 'friend' }))).toEqual({ how: 'said', word: 'friend' })
    expect(from(held, order('o', { came, heard: 'social' }))).toMatchObject({ how: 'said', word: 'social', advert: 'ad2' })
  })
  it('works it out from the same customer, and calls that a guess', () => {
    const talk = { id: 't', row: 'kim', came: { first: t(3, { route: 'r1' }) } } as unknown as Thread, kim = { ...by, id: 'kim', table: 'people', values: {} } as unknown as Row
    expect(from({ ...held, thread: [talk], row: [kim] }, order('o', { row: 'kim' }))).toMatchObject({ how: 'guess', advert: 'ad1' })
    expect(from({ ...held, thread: [talk], row: [kim] }, order('o', { thread: 't' }))).toMatchObject({ how: 'guess', advert: 'ad1' })
  })
})

describe('what an advert brought', () => {
  const TABLE = { ...by, id: 'goods', name: 'Goods', views: [], stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] } as unknown as Table, row = (id: string) => ({ ...by, id, table: 'goods', order: 1, made: 1, values: { name: id } }) as unknown as Row, day = '2026-06-20'
  const adverts = [advert('ad1', 'Summer', { days: [{ day, spent: 1001, shown: 9, pressed: 3, got: 1 }] }), advert('ad2', 'Cups', { net: 'google', good: 'cup', days: [{ day, spent: 300, shown: 9, pressed: 3, got: 0 }] }), advert('ad3', 'Nothing', { days: [{ day, spent: 50, shown: 1, pressed: 0, got: 0 }] })], routes: Route[] = [{ ...by, id: 'r1', code: 'abcdefg', name: 'Leaflet', to: '/s', for: 'paper', advert: 'ad1' }]
  const orders = [order('o1', { came: { first: t(1, { route: 'r1' }) } }, [['tea', 1, 1000], ['cup', 2, 1000]]), order('o2', { heard: 'friend' }), order('o3'), order('o4', { came: { first: t(1, { route: 'r1' }) }, back: [{ id: 'b', by: 'ann', at: NOW + DAY, lines: [{ line: 'l0', count: 1 }], why: 'broken' }] } as unknown as Partial<Order>)]
  const held: Held = { house: [{ id: 'house', currency: 'USD' } as House], table: [TABLE], row: [row('tea'), row('cup')], order: orders, advert: adverts, route: routes }, here = world(held), asked: Asked = { facts: earnedOf(here, { costs: true }).facts, orders, adverts, route: (id) => routes.find((one) => one.id === id), from: sourcesOf(here).of, since: '2026-06-01', until: '2026-06-30', currency: 'USD', costs: true }
  it('shares cents so that the parts add up', () => { for (const [cents, weights] of [[1001, [1, 1, 1]], [1, [5, 5]], [0, [1]], [999, [0, 3, 7]]] as [number, number[]][]) expect(shared(cents, weights).reduce((n, one) => n + one, 0)).toBe(cents) })
  it.each(VIEWS)('adds up to all that was sold and spent, by %s', (view) => {
    const { lines, all } = broughtBy(asked, view), sum = (of: 'net' | 'spent' | 'left') => lines.reduce((n, one) => n + (one[of] ?? 0), 0)
    expect(sum('net')).toBe(all.net); expect(sum('spent')).toBe(1351); expect(all.spent).toBe(1351); expect(sum('left')).toBe(all.left)
  })
  it('says what nobody knows, last, and never shares it', () => {
    const { lines, unknown, all } = broughtBy(asked, 'advert')
    expect(lines.at(-1)).toMatchObject({ id: '', orders: 1, net: 1000 }); expect(unknown).toBe(1000); expect(all.orders).toBe(3)
    expect(lines.find((one) => one.id === 'advert/ad3')).toMatchObject({ orders: 0, net: 0, spent: 50 })
    expect(broughtBy({ ...asked, facts: [] }, 'channel').lines.at(-1)).toMatchObject({ id: '', orders: 0 })
  })
  it('counts no order of which all came back, and takes what came back off it', () => expect(broughtBy(asked, 'advert').lines.find((one) => one.id === 'advert/ad1')).toMatchObject({ orders: 1, net: 3000 }))
  it('puts the spend of an advert for one thing on that thing', () => expect(broughtBy(asked, 'product').lines.find((one) => one.id === 'cup')!.spent).toBe(300 + 667))
  it('names the way', () => { expect(channelIn({ how: 'known', route: 'r1' }, routes[0])).toBe('paper'); expect(channelIn({ how: 'none' }, undefined)).toBe('') })
  it('says who sold what from where, beside the time before', () => {
    const f = asked.facts, lines = sellersBy(f.filter((one) => one.id !== 'o3'), f.filter((one) => one.id === 'o3'), (id) => (id === 'o2' ? 'friend' : id === 'o3' ? '' : 'paper'))
    expect(lines).toHaveLength(1); expect(lines[0]!.net).toBe(lines[0]!.from.reduce((n, one) => n + one.net, 0)); expect(lines[0]!.was).toBe(1000); expect(lines[0]!.from.at(-1)).toMatchObject({ id: '', net: 0, was: 1000 })
  })
})
