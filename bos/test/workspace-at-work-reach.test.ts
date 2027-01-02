// Whom the words of an agent at work can reach by themselves. A made-up shop with the one assistant the shop starts with: no limits of its
// own, so the usual ones hold. Every tool that sends is tried through the real loop, the real MCP door and the real masks.
import { mkdtempSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Person, Table } from '../workspace/src/base/model.ts'
import { giveJob } from '../workspace/src/agents/jobs.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { openAtWork, type RpcReply } from '../workspace/src/server/at-work.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openPhones, type Told } from '../workspace/src/server/phone.ts'

const cleanups: (() => unknown)[] = []
afterEach(async () => { for (const one of cleanups.splice(0).reverse()) await one() })
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@quay.test`, access: 'member', ...part })
const GOODS = { id: 'goods', name: 'Goods', one: 'Product', order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'whose', name: 'Whose', type: 'person' }] } as unknown as Table
type Call = [name: string, input: Record<string, unknown>]

async function shop({ may, house = {} }: { may?: Person['may']; house?: Partial<House> }, calls: Call[], last: string) {
  const folder = mkdtempSync(join(tmpdir(), 'reach-')), keep = sqliteKeep(folder)
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }), () => keep.close())
  const start = bare({ name: 'Quay', currency: 'USD', lang: 'en', zone: 'UTC' }, person('ann', { access: 'owner', name: 'Ann Owner' }))
  const box = new Box(memorySource(), { ...start, house: start.house!.map((one) => ({ ...one, ...house, ai: { prices: { m: { input: 1, output: 1 } }, ...house.ai } })),
    person: [person('ann', { access: 'owner', name: 'Ann Owner' }), person('hana', { name: 'Hana Moss', boss: 'ann' }), person('helper', { name: 'Helper', agent: true, plain: true, mind: { service: 'ai-custom', model: 'm', on: true }, ...(may ? { may } : {}) })],
    table: [GOODS], row: [{ id: 'kettle', table: 'goods', order: 1, by: 'ann', at: 1, values: { name: 'Kettle' } }], deed: [], turn: [], job: [], message: [],
    desk: [{ id: 'front', name: 'Front', order: 1, lead: 'ann', who: ['ann', 'hana', 'helper'], by: 'ann', at: 1 }],
    thread: [{ id: 'th1', desk: 'front', wire: 'zalo', state: 'open', at: Date.now(), heard: Date.now(), who: { name: 'Customer A', handle: '+84900000001' } }, { id: 'sup', desk: 'front', wire: 'email', state: 'open', at: Date.now(), heard: Date.now(), who: { name: 'Supplier B', handle: 'b@supplier.test' } }],
    order: [{ id: 'o1', number: '1001', state: 'draft', currency: 'USD', who: 'Customer A', steps: [], lines: [{ id: 'l1', words: 'Kettle', count: 1, price: 1000 }], by: 'ann', at: 1, made: 1, day: '2026-12-31', paid: [] }],
  } as never)
  box.me = 'ann'
  const models = await openDoor({ keep, box }), pressed: Told[] = []
  const phones = openPhones({ keep, box, seat: async () => box, inFront: () => false, from: 'https://quay.test', post: async (_line, words) => { pressed.push(JSON.parse(words) as Told); return 'sent' } })
  cleanups.push(() => phones.stop())
  await phones.join('hana', { endpoint: 'https://fcm.googleapis.com/fcm/send/made-up', keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } }, 'Phone')
  const rpc = async (who: string, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => {
    const { request, lost, told } = await models.agent(who, new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }))
    if (lost) return (await lost.json()) as RpcReply
    const before = box.me; box.me = who
    let answer: Response
    try { answer = await hands(request, who, box) } finally { box.me = before }
    return (await (await told(answer)).json()) as RpcReply
  }
  const script = [...calls.map(([name, input], at) => ({ message: { role: 'assistant', content: null, tool_calls: [{ id: `c${at}`, type: 'function', function: { name, arguments: JSON.stringify(input) } }] }, finish_reason: 'tool_calls' })), { message: { role: 'assistant', content: last }, finish_reason: 'stop' }]
  const atwork = openAtWork({ box, keep, vault: { get: async () => ({ address: 'https://model.test/v1', key: 'sk-made-up-key-000000', protocol: 'openai' }) }, models, rpc, sleep: async () => {}, guardAddress: async () => true,
    fetch: (async () => Response.json({ id: 'r', choices: [script.shift()], usage: { prompt_tokens: 10, completion_tokens: 10 } })) as unknown as typeof fetch })
  const job = giveJob(box, 'helper', 'Look after the customers.')
  await atwork.look(); await atwork.quiet()
  return { box, job: () => box.one('job', job.id)!, script, phones, pressed, sent: () => box.all('turn').filter((one) => one.way === 'out').map((one) => one.words) }
}
const TO_THEM: Call[] = [
  ['reply', { to: 'thread/th1', words: 'WORDS OF THE MODEL' }], ['reply', { to: 'thread/sup', words: 'WORDS OF THE MODEL' }],
  ['send_paper', { what: 'order/o1', to: 'thread/th1' }], ['order', { order: 'order/o1', state: 'confirmed' }],
]
const DAY_ONE = {}, REPLIES_ON = { house: { ai: { reply: { on: true, topics: ['kettle'] } } } as Partial<House> }

describe.each([['as the shop starts', DAY_ONE], ['with the written replies switched on', REPLIES_ON]])('%s', (_, settings) => {
  it.each(TO_THEM)('%s %o goes nowhere until a person says yes', async (...call) => {
    const { box, job, sent } = await shop(settings, [call], 'Done.')
    expect({ sent: sent(), papers: box.all('letter').length, order: box.one('order', 'o1')!.state }).toEqual({ sent: [], papers: 0, order: 'draft' })
    expect(box.all('deed').map((one) => [one.by, one.state])).toEqual([['helper', 'asks']])
    expect(job().state).not.toBe('done')
  })
})
it('notices when the guard is gone: who may write to customers alone does so at once', async () => {
  const { sent } = await shop({ may: { customers: 'alone' } }, [TO_THEM[0]!], 'Done.')
  expect(sent()).toEqual(['WORDS OF THE MODEL'])
})
/** The ways to a colleague. The limits are those the shop's own assistant starts with. */
const TO_STAFF: Call[] = [
  ['say', { to: ['Hana Moss'], words: 'WORDS OF THE MODEL' }], ['say', { to: ['row/kettle'], words: '@Hana Moss WORDS OF THE MODEL' }],
  ['reply', { to: 'thread/th1', note: '@Hana Moss WORDS OF THE MODEL' }], ['reply', { to: 'thread/th1', give_to: 'Hana Moss', note: 'WORDS OF THE MODEL' }],
]
const rings = async ({ box, phones, pressed }: Awaited<ReturnType<typeof shop>>) => {
  phones.heard([...box.all('message').map((now) => ({ of: 'message' as const, was: null, now })), ...box.all('notice').map((now) => ({ of: 'notice' as const, was: null, now }))])
  await new Promise((done) => setTimeout(done, 1_800))
  return pressed.map((one) => one.body).join()
}
describe('the phone of a colleague', () => {
  it.each(TO_STAFF)('%s %o does not ring it until a person says yes', async (...call) => {
    const at = await shop({ may: { talk: 'asks', pages: 'asks', days: 'asks' } }, [call], 'Done.')
    expect(await rings(at)).toBe('')
    expect(at.box.all('deed').map((one) => [one.by, one.state])).toEqual([['helper', 'asks']])
  })
  it.each(TO_STAFF)('%s %o rings it at once where nobody set that limit', async (...call) => {
    expect(await rings(await shop({}, [call], 'Done.'))).toContain('WORDS OF THE MODEL')
  })
})
it('a row it gives to a colleague rings no phone', async () => {
  const at = await shop(DAY_ONE, [['put_rows', { table: 'Goods', rows: [{ row: 'kettle', values: { Whose: 'Hana Moss', Name: 'WORDS OF THE MODEL' } }] }]], 'Done.')
  expect(at.box.one('row', 'kettle')!.values).toMatchObject({ name: 'WORDS OF THE MODEL', whose: ['hana'] }); expect(await rings(at)).toBe('')
})
it('what it found goes to whoever gave it the job, and to nobody else', async () => {
  const { box, job, sent } = await shop(DAY_ONE, [], 'LAST WORDS')
  expect([job().state, sent(), box.all('message'), box.all('notice').map((one) => [one.to, one.words])]).toEqual(['done', [], [], [['ann', 'LAST WORDS']]])
})
