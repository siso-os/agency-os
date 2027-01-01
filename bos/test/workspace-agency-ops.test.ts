import { expect, it, vi } from 'vitest'
import { freeQuiet } from '../workspace/src/agents/hold.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Kind } from '../workspace/src/base/model.ts'
import { buyersOf } from '../workspace/src/customers/who.ts'
import { agree, deedWaits } from '../workspace/src/hands/answer.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { AGENCY_OPS_PLACES, agencyOps } from '../workspace/src/sample/agency-ops.ts'
import * as MODULES from '../workspace/src/kinds.ts'
import { pagesOf } from '../workspace/src/roles/pages.ts'
import { PART } from '../workspace/src/roles/things.ts'
import { judge, sees, told } from '../workspace/src/server/sight.ts'
import { faultsIn } from '../workspace/src/server/sound.ts'
import { progressOf } from '../workspace/src/targets/index.ts'

it.each(['en', 'vi'] as const)('starts empty and honest in %s with every agency page and table ready', lang => {
  const held = agencyOps({ lang, currency: lang === 'vi' ? 'VND' : 'GBP' }), box = new Box(memorySource(), held)
  expect(faultsIn(held)).toEqual([])
  expect(held.row ?? []).toEqual([])
  expect(held.thread ?? []).toEqual([])
  expect(buyersOf(box)).toEqual([])
  expect(held.table!.map(table => table.id)).toEqual(['tasks', 'clients', 'projects', 'deliverables', 'approvals', 'client-desk-updates'])
  expect(held.list).toMatchObject([{ id: 'onboarding', who: ['me'], steps: [{ ask: 'tick' }, { ask: 'tick' }, { ask: 'tick' }] }])
  expect(held.house![0]!.ledger).toEqual(lang === 'vi' ? { on: true, list: 'vn' } : { on: true })
  for (const id of AGENCY_OPS_PLACES) expect(isOn(held.house![0]!, id), id).toBe(true)
  for (const id of ['customers', 'tables', 'yes', 'retainer', 'repeats', 'money', 'time', 'people', 'hiring', 'profit', 'bank', 'cash', 'accounts', 'orders', 'bespoke', 'outside']) {
    expect(isOn(held.house![0]!, id), id).toBe(true)
  }
  for (const id of ['client-desk', 'whatsapp', 'task-os']) expect(isOn(held.house![0]!, id), id).toBe(false)
  expect(held.person!.every(one => !one.email && !one.phone)).toBe(true)
})

it.each(['en', 'vi'] as const)('populates linked example rows only when asked for in %s', lang => {
  const held = agencyOps({ lang }, { examples: true }), box = new Box(memorySource(), held)
  expect(faultsIn(held)).toEqual([])
  const house = held.house![0]!
  expect([house.name, house.me, ...['talent', 'claims'].map(id => isOn(house, id))]).toEqual(['Paper Moon', 'iris', true, true])
  // Nothing made up can reach anybody.
  expect(held.person!.flatMap(one => (one.email ? [one.email] : [])).filter(email => !email.endsWith('@papermoon.example'))).toEqual([])
  expect(buyersOf(box).map(one => one.name)).toEqual(expect.arrayContaining(['Juno Ash', 'Vela Noor', 'Kit Marlow', 'Theo Lark']))
  // A conversation never opens blank.
  for (const thread of held.thread!) expect((held.turn ?? []).some(turn => turn.thread === thread.id), thread.id).toBe(true)
  const tables = ['clients', 'projects', 'deliverables', 'approvals', 'tasks', 'client-desk-updates']
  for (const id of tables) expect(held.row!.some(row => row.table === id), id).toBe(true)
  for (const row of held.row!.filter(row => tables.includes(row.table))) {
    const table = box.one('table', row.table)!
    for (const link of table.fields.filter(field => field.type === 'link')) {
      for (const target of (row.values[link.id] ?? []) as string[]) expect(box.one('row', target)?.table).toBe(link.to)
    }
  }
})

/** What a page of the agency opens on. A page added to the places has to be named here or keep kinds of its own, or this fails. */
const KEEPS: Record<string, Kind[]> = {
  customers: ['row'], tables: ['table'], inbox: ['thread'], reach: ['row'], orders: ['order'], bespoke: ['order'], outside: ['visit'], retainer: ['row'], money: ['bill'], repeats: ['repeat'], time: ['shift'],
  checks: ['round'], calendar: ['day'], docs: ['doc'], people: ['person'], pay: ['payrun'], hiring: ['case'], profit: ['bill'], cash: ['payment'], accounts: ['login'], agents: ['person'], talk: ['message'],
}
/** Worked out from other pages, so they keep nothing. */
const NO_ROWS = ['home', 'day', 'yes']

it('opens no page of the agency empty with examples on', () => {
  const held = agencyOps({}, { examples: true }) as Record<string, unknown[]>
  const modules = new Map(Object.values(MODULES).map(one => [one.id as string, Object.keys(one.kinds)]))
  const empty: string[] = []
  for (const page of AGENCY_OPS_PLACES.filter(id => !NO_ROWS.includes(id))) {
    // Every kind a module keeps has something in it: a page of two tabs has neither empty.
    const kinds = KEEPS[page] ?? modules.get(page)
    if (!kinds) empty.push(`${page}: say what it keeps`)
    else empty.push(...kinds.filter(kind => !held[kind]?.length).map(kind => `${page}: ${kind}`))
  }
  expect(empty).toEqual([])
})

it('never shows a junior or the talent money, pay or a yes to give', () => {
  const held = agencyOps({}, { examples: true }) as Record<string, { id: string }[]>, box = new Box(memorySource(), held as Held)
  const people = box.all('person').filter(one => !one.agent), junior = people.filter(one => one.roles?.includes('ag-role-staff')), talent = people.filter(one => one.talent)
  expect([junior.length > 5, talent.length]).toEqual([true, 1])
  // Everybody who works here has a role: somebody without one is shown everything.
  expect(people.filter(one => one.access === 'member' && !one.talent && !one.roles?.length).map(one => one.id)).toEqual([])
  for (const one of junior) {
    const pages = pagesOf(box, one)!
    for (const page of ['money', 'pay', 'profit', 'bank', 'cash', 'revshare', 'retainer', 'repeats', 'orders', 'bespoke']) expect(pages.has(page), `${one.id} opens ${page}`).toBe(false)
  }
  for (const one of [...junior, ...talent]) {
    for (const kind of Object.keys(held) as Kind[]) {
      if (!['bills', 'wages'].includes(PART[kind] ?? '') && kind !== 'saleclaim') continue
      // A talent reads their own statements and the bills made out of their own work; nothing of the house's.
      if (one.talent && (kind === 'tstatement' || kind === 'bill')) continue
      // Their own pay terms and hours are theirs to read.
      for (const item of held[kind]!) {
        // Their own pay is theirs to read: their terms, and their own line of a pay run with nobody else's beside it.
        if ((item as { who?: string }).who === one.id) continue
        // And a sale claim they sent themselves.
        if (kind === 'saleclaim' && !one.talent && (item as { by?: string }).by === one.id) continue
        if (kind === 'payrun' && sees(box, one.id, kind, item as never)) { const shown = told(box, one.id, kind, item as never, item) as { lines?: { who: string }[] }; expect((shown.lines ?? []).filter(line => line.who !== one.id), `${one.id} reads ${item.id}`).toEqual([]) }
        else expect(sees(box, one.id, kind, item as never), `${one.id} sees ${kind} ${item.id}`).toBe(false)
      }
    }
  }
})

it('queues one owner decision per example client and writes only private notes on approval', () => {
  const held = agencyOps({ zone: 'UTC' }, { examples: true }), box = new Box(memorySource(), held)
  const mine = () => box.all('deed').filter(deed => JSON.stringify(deed).match(/creator-review|partner-intake/))
  const notes = () => box.all('turn').filter(turn => turn.way === 'note' && /creator-review|partner-intake/.test(turn.thread))
  const monday = Date.UTC(2026, 11, 28, 9)
  freeQuiet(box, monday)
  freeQuiet(box, monday + 1)
  expect(mine()).toHaveLength(2)
  expect(notes()).toEqual([])
  for (const deed of mine()) {
    expect(deedWaits(box, deed)).toEqual(['iris'])
    expect(agree(box, deed)).toBe('done')
  }
  expect(notes()).toHaveLength(2)
})

it('counts the example posts: a target met, one nearly there, one behind and a new client on its way', () => {
  const held = agencyOps({ lang: 'en' }, { examples: true }), now = Date.now(), month = new Date(now).toISOString().slice(0, 7)
  const counted = Object.fromEntries(held.posttarget!.filter(one => one.month === month).map(one => [one.client, progressOf(one, held.clientpost!, held.viewaccount!, held.viewsnap!, now).counted]))
  expect(counted).toEqual({ 'cl-juno': 7, 'cl-vela': 3, 'cl-kit': 4, 'cl-theo': 2 })
})

it('counts all four clients on day 1 right after midnight and through day 19', () => {
  for (const now of [Date.UTC(2027, 0, 1, 0, 5), Date.UTC(2027, 0, 1, 0, 15), Date.UTC(2027, 0, 19, 12, 0)]) {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    try {
      const held = agencyOps({ lang: 'en' }, { examples: true }), month = new Date(now).toISOString().slice(0, 7)
      const counted = Object.fromEntries(held.posttarget!.filter(one => one.month === month).map(one => [one.client, progressOf(one, held.clientpost!, held.viewaccount!, held.viewsnap!, now).counted]))
      expect(counted).toEqual({ 'cl-juno': 7, 'cl-vela': 3, 'cl-kit': 4, 'cl-theo': 2 })
    } finally { vi.useRealTimers() }
  }
})

it('lets staff send a sale claim and see their own, nobody else\u2019s, and no other money', () => {
  const held = agencyOps({ lang: 'en' }, { examples: true }), box = new Box(memorySource(), held)
  const june = box.one('person', 'june')!, own = held.saleclaim!.filter((one) => one.by === 'june'), others = held.saleclaim!.filter((one) => one.by !== 'june')
  expect([own.length > 0, others.length > 0]).toEqual([true, true])
  expect(['claims', 'quests', 'coach', 'revshare', 'orders'].map((page) => pagesOf(box, june)!.has(page))).toEqual([true, true, true, false, false])
  for (const one of own) expect([sees(box, 'june', 'saleclaim', one), told(box, 'june', 'saleclaim', one, one).amount]).toEqual([true, one.amount])
  for (const one of others) expect(sees(box, 'june', 'saleclaim', one), one.ref).toBe(false)
  for (const one of held.shareinvoice!) expect(sees(box, 'june', 'shareinvoice', one)).toBe(false)
  for (const one of held.order ?? []) expect(sees(box, 'june', 'order', one)).toBe(one.by === 'june' || one.whose === 'june')
  const now = Date.now(), claim = { ...own[0]!, id: 'sent-now', ref: 'NEW-1', state: 'submitted' as const, changed: now, at: now, soldAt: now - 1000, yes: undefined, no: undefined, paid: undefined }
  expect(judge(box, 'june', { of: 'saleclaim', was: null, now: claim })).toBe(true)
  // Saying yes to it, or paying it, is not theirs.
  const waiting = { ...own[0]!, state: 'submitted' as const, yes: undefined, paid: undefined }
  expect(judge(box, 'june', { of: 'saleclaim', was: waiting, now: { ...waiting, state: 'approved', changed: now, yes: { by: 'june', at: now } } })).not.toBe(true)
})

it('says where to pay on the made-up agency, so it can send a bill', () => {
  expect(agencyOps({ lang: 'en' }, { examples: true }).house![0]!.payto).toBeTruthy()
})
