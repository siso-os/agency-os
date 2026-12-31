// Synthetic credentials only. Exercise the actual workspace HTTP handler, vault and MCP path.
import { randomBytes } from 'node:crypto'
import { afterEach, expect, it } from 'vitest'
import { AT, edit, named, open, shutAll, team, WORD } from './workspace-ways-kit.ts'
import { hands, listFor } from '../workspace/src/hands/mcp.ts'
import { accountCosts } from '../../spend/src/accounts.ts'
import { buildMonth, type CommitmentRecord } from '../../spend/src/view.ts'
import { buildWaste } from '../../spend/src/waste.ts'
import { buildLimits } from '../../spend/src/limits.ts'
import { bind } from '../workspace/ops/accounts/paired.mjs'
import type { Runner, Start } from '../workspace/src/accounts/sessions.ts'
import type { Screen } from '../workspace/src/accounts/contract.ts'
import type { Login } from '../workspace/src/base/model.ts'

afterEach(shutAll)
function local() {
  const seen: Start[] = [], stopped: string[] = []
  const runner: Runner = {
    ready: () => true,
    async start(input) {
      seen.push(input)
      return input.action === 'count-unread' ? { count: 3 } : { code: { account: input.account, nonce: input.nonce, mailbox: input.mailbox, received: Date.now(), digits: '615374' } }
    },
    async frame() { return new Uint8Array([1,2,3]) },
    async stop(nonce) { stopped.push(nonce) },
  }
  return { runner, seen, stopped }
}

async function office(runner?: Runner) {
  const first = () => {
    const held = team()
    held.house![0]!.places = ['+accounts']
    held.job = [{ id: 'morning', title: 'Morning mail', state: 'running', cost: 0, by: 'ann', agent: 'scout', at: Date.now(), steps: [], lines: [] }]
    return held
  }
  const now = new Date('2026-12-26T12:00:00Z')
  const plan: CommitmentRecord = {
    id: 'plan', vendor: 'Studio', client: 'Paper Moon', source: 'manual', source_id: '', note: 'private',
    item: 'Mail', kind: 'software', period: 'year', amount_minor: '9600', currency: 'GBP',
    started_on: '2026-01-05', anchor_on: '2026-01-05', state: 'active', ended_on: null, usage_key: '',
  }
  const month = buildMonth({
    month: '2026-12', today: '2026-12-26', charges: [], usage: [], sources: [], rates: [],
    commitments: [plan, { ...plan, id: 'other', item: 'Unlinked' }],
    fx: { on: false, source: null, error: null, unquoted: [] },
    waste: buildWaste({ sums: [], span: { first: null, last: null, hours: 0, machines: [] }, now, current: true }),
    limits: buildLimits([], now),
  })
  const os = await open(undefined, { first, hands, accounts: { house: 'paper', runner, spend: async () => accountCosts(month) } })
  const ann = await named(os, 'ann'), bob = await named(os, 'bob')
  const one: Login = { id: 'studio', name: 'Mail', kind: 'other', user: 'studio@papermoon.example', who: ['bob'], by: 'ann', at: 1 }
  expect((await ann.put(edit('login', null, one))).status).toBe(200)
  await ann.say('POST', '/api/sure', { word: WORD })
  expect((await ann.say('POST', '/api/logins/studio', { word: 'synthetic-studio' })).status).toBe(200)
  expect((await ann.put(edit('accounts', null, { id: one.id, client: 'Studio', commitment: 'plan', by: 'ann', at: 1 }))).status).toBe(200)
  const view = () => bob.say<Screen>('POST', '/api/accounts', { id: 'studio', action: 'open' })
  return { os, ann, bob, view }
}

it('keeps the linked Spend projection available offline and hides unrelated commitments', async () => {
  const { ann, view } = await office()
  const desk = await ann.say<{ online: boolean; costs: { id: string }[] }>('GET', '/api/accounts')
  expect(desk.online).toBe(false)
  expect(desk.costs).toEqual([{ id: 'plan', monthly: 800, currency: 'GBP', renew: '2027-01-05' }])
  expect((await view()).status).toBe(404)
})

it.each(['left','unshared'])('binds a screen to the opening session and stops the browser on %s', async reason => {
  const { runner, stopped } = local(), { os, ann, bob, view } = await office(runner)
  const screen = await view()
  expect(screen.status).toBe(200)
  expect(screen.code?.digits.length).toBe(6)
  expect(screen.code!.until).toBeLessThanOrEqual(Date.now() + 120000)
  expect((await ann.ask('GET', '/api' + screen.address)).status).toBe(404)
  expect((await bob.ask('GET', '/api' + screen.address)).status).toBe(200)
  if (reason === 'left') {
    const person = os.box.one('person','bob')!
    expect((await ann.put(edit('person', person, { ...person, left: { by: 'ann', at: Date.now() } as never }))).status).toBe(200)
  } else {
    const login = os.box.one('login', 'studio')!
    expect((await ann.put(edit('login', login, { ...login, who: [] }))).status).toBe(200)
  }
  expect(stopped).toHaveLength(1)
  expect((await bob.ask('GET', '/api' + screen.address)).status).not.toBe(200)
  const journal = JSON.stringify(await os.keep.since(0,500))
  expect(journal).not.toContain('615374')
  expect(journal).not.toContain('synthetic-studio')
  expect(journal).toContain('signed-in')
})

it.each(['account', 'mailbox', 'nonce', 'expired'])('rejects a mismatched challenge (%s)', async bad => {
  const { runner, stopped } = local()
  runner.start = async input => ({ code: { account: input.account, nonce: input.nonce, mailbox: input.mailbox, received: Date.now(), digits: '123456',
    ...(bad === 'expired' ? { received: Date.now() - 120001 } : { [bad]: 'wrong' }) } })
  const { view } = await office(runner)
  expect((await view()).status).toBe(404)
  expect(stopped).toHaveLength(1)
})

it('a stolen pairing key on another IPC port, another house, or a replay cannot operate the runner', () => {
  const port = {}, key = randomBytes(32), accepts = bind(port, key, 'paper'), packet = { house: 'paper', id: 'one', key }
  expect(accepts({}, packet)).toBe(false)
  expect(accepts(port, { ...packet, house: 'other' })).toBe(false)
  expect(accepts(port, { ...packet, key: randomBytes(32) })).toBe(false)
  expect(accepts(port, packet)).toBe(true)
  expect(accepts(port, packet)).toBe(false)
})

it('report asks once, only a keeper can allow it, duplicate decisions run once and the agent gets only the count', async () => {
  const { runner, seen } = local(), { os, ann, bob } = await office(runner)
  const { key } = await ann.say<{ key: string }>('POST', '/api/keys', { agent: 'scout', name: 'Test' })
  async function report() {
    const result = await os.fetch(new Request(AT + '/mcp', { method:'POST', headers:{ authorization:'Bearer ' + key, 'content-type':'application/json' },
      body:JSON.stringify({ jsonrpc:'2.0', method:'tools/call', id:1, params:{ name:'account', arguments:{ job:'job/morning', account:'studio' } } }) }))
    return (await result.json() as { result: { content: { text: string }[] } }).result.content[0]!.text
  }
  expect(await report()).toBe('Waiting for the keeper')
  const ticket = os.box.one('accounts','studio')!.request!.id
  expect(await report()).toBe('Waiting for the keeper')
  expect(seen).toHaveLength(0)
  const decide = (by: typeof bob) => by.say('POST','/api/accounts',{ action:'decide', id:'studio', ticket, allow:true })
  expect((await decide(bob)).status).toBe(404)
  const attempts = await Promise.all([decide(ann), decide(ann)])
  expect(attempts.map(a => a.status).sort()).toEqual([200,404])
  expect(await report()).toBe('Unread messages: 3')
  expect(seen.map(one => one.action)).toEqual(['count-unread'])
})
it('tells an agent of the account tool only where the block is on, and the usual list stays small', () => {
  const told = (...places: string[]) => listFor({ one: () => ({ places }) } as never)
  expect(told('+accounts').some((one) => one.name === 'account')).toBe(true)
  expect(told('-accounts', '-stores').some((one) => one.name === 'account')).toBe(false)
  expect(JSON.stringify(told('-accounts', '-stores')).length).toBeLessThan(60_000)
})

it.runIf(process.env.ACCOUNTS_BROWSER === '1')('opens the paired child and the synthetic mailbox through the real vault and HTTP session', async () => {
  const { pairedRunner } = await import('../workspace/ops/accounts/paired.mjs')
  const runner = pairedRunner('paper', [{ account:'studio', mailbox:'studio@papermoon.example', password:'synthetic-studio' }])
  try {
    await runner.connected
    const { view, bob, ann, os } = await office(runner)
    const reply = await view()
    expect(reply.status).toBe(200)
    expect(reply.code?.digits.length).toBe(6)
    const frame = async () => {
      const response = await bob.ask('GET','/api' + reply.address)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('image/png')
      expect(response.headers.get('cache-control')).toContain('no-store')
      return new Uint8Array(await response.arrayBuffer())
    }
    const before = await frame()
    expect(before.slice(0,4)).toEqual(new Uint8Array([137,80,78,71]))
    await new Promise(resolve => setTimeout(resolve,1100))
    expect(Buffer.compare(before,await frame())).not.toBe(0)
    const login = os.box.one('login','studio')!
    expect((await ann.put(edit('login', login, { ...login, who: [] }))).status).toBe(200)
    expect((await bob.ask('GET','/api' + reply.address)).status).toBe(404)
    expect(os.box.one('accounts','studio')?.recent?.some(use => use.event === 'signed-in')).toBe(true)
  } finally { await runner.close() }
}, 90000)
