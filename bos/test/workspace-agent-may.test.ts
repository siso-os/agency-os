// What an agent may do alone: safe defaults for money out, customer messages, deletes and rights;
// server-enforced business-wide rules in one place; and a person's yes counts once.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Deed, Held, Person, Row, Table, Thread } from '../workspace/src/base/model.ts'
import { clearAgentStep, resetHouseSteps, setHouseStep, setStep } from '../workspace/src/agents/trust.ts'
import { agree, agreeAs, refuse } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { leashOf, REACHES, USUAL, weigh } from '../workspace/src/hands/may.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { mayWrite, turnsSight, type Here } from '../workspace/src/server/sight.ts'
import { WITH } from '../workspace/src/server/with.ts'

const folders: string[] = [], up: Served[] = []
afterEach(async () => {
  setLocale('en')
  for (const one of up.splice(0)) await one.close()
  for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true })
})

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const TASKS: Table = { id: 'tasks', name: 'Tasks', order: 1, fields: [{ id: 'task', name: 'Task', type: 'text' }] } as unknown as Table

function makeHeld(): Held {
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC' }, PERSON('ann', { access: 'owner', name: 'Ann' }))
  return {
    ...start,
    person: [
      ...start.person!,
      PERSON('bob', { name: 'Bob', access: 'member' }),
      PERSON('scout', { name: 'Scout', agent: true, boss: 'ann' }),
      PERSON('quill', { name: 'Quill', agent: true, boss: 'ann' }),
    ],
    table: [TASKS],
    row: [{ id: 'r1', table: 'tasks', order: 1, by: 'ann', at: 1, made: 1, values: { task: 'Existing task' } } as unknown as Row],
    thread: [{ id: 'th1', wire: 'web', state: 'open', at: Date.now(), heard: Date.now(), who: { name: 'Customer A', handle: 'a@example.com' } } as unknown as Thread],
    deed: [],
    bill: [],
    turn: [],
  }
}

describe('what an agent may do alone', () => {
  it('defaults money out, messages to customers, deletes and rights to ask first or never, and blocks self-rights edits', () => {
    expect(USUAL.money).toBe('asks')
    expect(USUAL.customers).toBe('asks')
    expect(USUAL.delete).toBe('asks')
    expect(USUAL.people).toBe('never')
    for (const reach of REACHES) expect(['alone', 'asks', 'owner', 'never']).toContain(USUAL[reach])

    const box = new Box(memorySource(), makeHeld())
    const scout = box.one('person', 'scout')!
    const bob = box.one('person', 'bob')!
    const house = box.one('house', 'house')!

    // Even if an agent had people:'alone' and setup:'alone', rights, roles, and house.agentMay are ALWAYS 'never'.
    const wide = { ...scout, may: { people: 'alone' as const, setup: 'alone' as const } }
    const roleEdit: Change[] = [{ id: 'c1', of: 'person', item: 'bob', was: bob, now: { ...bob, roles: ['admin'] }, by: 'scout', at: 1 }]
    const houseMayEdit: Change[] = [{ id: 'c2', of: 'house', item: 'house', was: house, now: { ...house, agentMay: { money: 'alone' } }, by: 'scout', at: 1 }]
    expect(weigh(wide, roleEdit).leash).toBe('never')
    expect(weigh(wide, houseMayEdit).leash).toBe('never')

    // Money out, customer messages, and deletes ask first by default.
    const billRes = act(box, 'scout', 'bill', { who: 'Mill', lines: [{ words: 'Paper', price: 50 }] })
    expect(billRes.wrong).toBeFalsy()
    expect(box.one('deed', billRes.deed)?.state).toBe('asks')
    expect(box.all('bill')).toHaveLength(0)

    const delRes = act(box, 'scout', 'remove', { what: ['row/r1'] })
    expect(delRes.wrong).toBeFalsy()
    expect(box.one('deed', delRes.deed)?.state).toBe('asks')
    expect(box.one('row', 'r1')?.bin).toBeUndefined()

    // Money-record deletions must satisfy the stricter money leash, not just delete.
    const scoutPay: Person = { ...scout, may: { delete: 'alone', money: 'never' } }
    const bookingDelete: Change = { id: 'cb', of: 'booking', item: 'bk1', was: { id: 'bk1', fee: 1000, state: 'hold' } as never, now: null, by: 'scout', at: 1 }
    expect(weigh(scoutPay, [bookingDelete]).leash).toBe('never')
    expect(weigh(scoutPay, [bookingDelete]).reaches).toContain('money')

    const msgRes = act(box, 'scout', 'reply', { to: 'thread/th1', words: 'Hello customer' })
    expect(msgRes.wrong).toBeFalsy()
    expect(box.one('deed', msgRes.deed)?.state).toBe('asks')
    expect(box.all('turn')).toHaveLength(0)
  })

  it('lets the owner change defaults for all agents in one place, respects per-agent overrides, and updates agent sight', () => {
    const box = new Box(memorySource(), makeHeld())
    const houseBefore = box.one('house', 'house')!

    // Owner tightens 'rows' across every agent in one press.
    setHouseStep(box, 'rows', 'asks')
    expect(leashOf(box.one('person', 'scout'), 'rows', box.one('house', 'house')?.agentMay)).toBe('asks')
    expect(leashOf(box.one('person', 'quill'), 'rows', box.one('house', 'house')?.agentMay)).toBe('asks')
    expect(turnsSight(box as unknown as Here, 'scout', { of: 'house', item: 'house', was: houseBefore, now: box.one('house', 'house') })).toBe(true)

    // Both Scout and Quill must now ask before adding rows.
    const sRow = act(box, 'scout', 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'From Scout' } }] })
    const qRow = act(box, 'quill', 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'From Quill' } }] })
    expect(box.one('deed', sRow.deed)?.state).toBe('asks')
    expect(box.one('deed', qRow.deed)?.state).toBe('asks')

    // Per-agent override on Quill allows Quill alone while Scout stays governed by business default.
    setStep(box, box.one('person', 'quill')!, 'rows', 'alone')
    const qRow2 = act(box, 'quill', 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Quill direct' } }] })
    expect(box.one('deed', qRow2.deed)?.state).toBe('done')

    // Clearing Quill's override puts Quill back under business defaults; resetting house restores safe USUAL defaults.
    clearAgentStep(box, box.one('person', 'quill')!)
    expect(leashOf(box.one('person', 'quill'), 'rows', box.one('house', 'house')?.agentMay)).toBe('asks')
    resetHouseSteps(box)
    expect(box.one('house', 'house')?.agentMay).toBeUndefined()
    expect(leashOf(box.one('person', 'scout'), 'rows', box.one('house', 'house')?.agentMay)).toBe('alone')

    // Non-owner cannot change house.agentMay.
    const nowHouse = box.one('house', 'house')!
    expect(mayWrite(box as unknown as Here, 'bob', { of: 'house', was: nowHouse, now: { ...nowHouse, agentMay: { money: 'alone' } } })).not.toBe(true)
    expect(mayWrite(box as unknown as Here, 'scout', { of: 'house', was: nowHouse, now: { ...nowHouse, agentMay: { money: 'alone' } } })).not.toBe(true)
  })

  it('counts a person’s yes once: double-agree, agreeAs after refuse, and repeated actions never bypass approval', () => {
    const box = new Box(memorySource(), makeHeld())
    box.me = 'ann'

    // 1. Agent asks to create a bill -> Ann says yes once -> calling agree again with the stale deed does nothing.
    const ask1 = act(box, 'scout', 'bill', { who: 'Mill', lines: [{ words: 'Ink', price: 25 }] })
    const staleDeed: Deed = { ...box.one('deed', ask1.deed)! }
    expect(agree(box, staleDeed, 'Approved')).toBe('done')
    expect(box.all('bill')).toHaveLength(1)
    expect(agree(box, staleDeed, 'Approved again')).toBe('moved')
    expect(box.all('bill')).toHaveLength(1)

    // 2. Approving ask1 did NOT grant standing permission: a second bill still asks first.
    const ask2 = act(box, 'scout', 'bill', { who: 'Mill', lines: [{ words: 'Ink 2', price: 25 }] })
    expect(box.one('deed', ask2.deed)?.state).toBe('asks')
    expect(box.all('bill')).toHaveLength(1)

    // 3. Refused customer reply cannot later be sent via agreeAs or agree.
    const replyAsk = act(box, 'scout', 'reply', { to: 'thread/th1', words: 'Draft reply' })
    const staleReply: Deed = { ...box.one('deed', replyAsk.deed)! }
    refuse(box, staleReply, 'No')
    expect(agreeAs(box, staleReply, 'Sneaky send')).toBe('moved')
    expect(agree(box, staleReply)).toBe('moved')
    expect(box.all('turn')).toHaveLength(0)

    // 4. An agent cannot call agree on its own deed.
    box.me = 'scout'
    expect(agree(box, box.one('deed', ask2.deed)!)).toBe('moved')
    expect(box.one('deed', ask2.deed)?.state).toBe('asks')
  })

  it('enforces house-wide agent rules and single-use approval on the live server', async () => {
    const AT = 'http://team.test'
    const folder = mkdtempSync(join(tmpdir(), 'os-agent-may-'))
    folders.push(folder)
    const os = await serve({ keep: sqliteKeep(folder), first: () => makeHeld(), ...WITH })
    up.push(os)

    const signIn = async (who: string) => {
      const link = (await os.link(who)).split('/').at(-1)
      const door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
      return door.headers.get('set-cookie')!.split(';')[0]!
    }
    const ownerCookie = await signIn('ann')
    const staffCookie = await signIn('bob')

    const { key } = (await (await os.fetch(new Request(`${AT}/api/keys`, { method: 'POST', headers: { origin: AT, cookie: ownerCookie, 'content-type': 'application/json' }, body: JSON.stringify({ agent: 'scout', name: 'Desk' }) }), '10.0.0.1')).json()) as { key: string }
    const mcp = async (name: string, args: Record<string, unknown>) => {
      const res = await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), '10.0.0.2')
      return (await res.json()) as { result?: { isError?: boolean; structuredContent?: { deedId?: string }; content?: { text: string }[] } }
    }

    // Staff cannot change house.agentMay on the server.
    const house = os.box.one('house', 'house')!
    const staffTry = await os.fetch(new Request(`${AT}/api/changes`, {
      method: 'POST',
      headers: { origin: AT, cookie: staffCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ changes: [{ id: 'ch-staff', of: 'house', item: 'house', was: house, now: { ...house, agentMay: { rows: 'never' } }, by: 'bob', at: Date.now() }] }),
    }), '10.0.0.1')
    expect(staffTry.status).toBe(403)

    // Owner sets rows -> 'never' in one place on the server -> Scout is immediately blocked over MCP.
    const ownerSet = await os.fetch(new Request(`${AT}/api/changes`, {
      method: 'POST',
      headers: { origin: AT, cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ changes: [{ id: 'ch-owner', of: 'house', item: 'house', was: house, now: { ...house, agentMay: { rows: 'never' } }, by: 'ann', at: Date.now() }] }),
    }), '10.0.0.1')
    expect(ownerSet.status).toBe(200)
    const blocked = await mcp('put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Blocked row' } }] })
    expect(blocked.result?.isError).toBe(true)
    expect(os.box.all('row').some((r) => r.values.task === 'Blocked row')).toBe(false)

    // Owner changes rows -> 'asks' -> Scout proposes a row -> Owner approves ONCE, second approval of same deed is refused.
    const house2 = os.box.one('house', 'house')!
    const ownerAsks = await os.fetch(new Request(`${AT}/api/changes`, {
      method: 'POST',
      headers: { origin: AT, cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ changes: [{ id: 'ch-owner-2', of: 'house', item: 'house', was: house2, now: { ...house2, agentMay: { rows: 'asks' } }, by: 'ann', at: Date.now() }] }),
    }), '10.0.0.1')
    expect(ownerAsks.status).toBe(200)
    const asked = await mcp('put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Needs yes' } }] })
    const deedId = asked.result?.structuredContent?.deedId
    expect(deedId).toBeTruthy()
    const waitingDeed = os.box.one('deed', deedId)!
    expect(waitingDeed.state).toBe('asks')

    const approveBatch = (tag: string) => ({
      changes: [
        ...waitingDeed.changes.map((c, n) => ({ ...c, id: `ch-yes-item-${tag}-${n}` })),
        { id: `ch-yes-deed-${tag}`, of: 'deed', item: waitingDeed.id, was: waitingDeed, now: { ...waitingDeed, state: 'done', said: { by: 'ann', at: Date.now() + Number(tag) } }, by: 'ann', at: Date.now() },
      ],
    })
    const [firstYes, secondYes] = await Promise.all([
      os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { origin: AT, cookie: ownerCookie, 'content-type': 'application/json' }, body: JSON.stringify(approveBatch('1')) }), '10.0.0.1'),
      os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { origin: AT, cookie: ownerCookie, 'content-type': 'application/json' }, body: JSON.stringify(approveBatch('2')) }), '10.0.0.1'),
    ])
    expect([firstYes.status, secondYes.status].sort()).toEqual([200, 403])
    expect(os.box.all('row').filter((r) => r.values.task === 'Needs yes')).toHaveLength(1)
  }, 30_000)
})
