// @vitest-environment node
// Another app of the business shows our pages inside its own (base/holder.ts): who may frame them, how its people come in, and what each may open.
import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { holderOf, pageAsked } from '../workspace/src/base/holder.ts'
import type { Ticket } from '../workspace/src/server/app-login.ts'
import { appLogin } from '../workspace/src/server/app-login.ts'
import { door, type OwnDoor } from '../workspace/src/server/own.ts'
import { house, type House } from './running/house.ts'

const DESK = 'https://app.example.test', KEY = 'k'.repeat(40)
const word = (said: object, key = KEY) => { const body = Buffer.from(JSON.stringify(said)).toString('base64url'); return `${body}.${createHmac('sha256', key).update(body).digest('base64url')}` }
let active = true, team: House
/** The app's own half, as a business writes it: the word is checked once, and it is asked again while somebody is here. */
function desk(): OwnDoor {
  const used = new Set<string>(), login = appLogin(new URL('http://127.0.0.1:9'), { signIn: '/in', current: '/me', cookie: 'sid' })
  const held = async (one: string): Promise<Ticket | number> => {
    const [body = '', sign = ''] = one.split('.')
    if (sign !== createHmac('sha256', KEY).update(body).digest('base64url') || used.has(sign)) return 401
    used.add(sign)
    const { email, name, jobs, owner } = JSON.parse(Buffer.from(body, 'base64url').toString())
    return { username: email, cookie: `desk=${email}`, confirmed: Date.now(), cookies: [], is: { name, email, jobs, owner }, check: async () => active, leave: () => undefined }
  }
  const none = () => new Response(null, { status: 404 })
  return Object.assign(door(async () => none()) as object, { open: door(async () => none()), whole: { login: Object.assign(login, { held }), open: [], wire: async () => none() } }) as unknown as OwnDoor
}
const come = (one: string, more: Record<string, string> = {}, next = '/people?embed=desk') => team.get('/api/door/held', { cookie: '', origin: DESK, 'sec-fetch-site': 'same-site', 'content-type': 'application/x-www-form-urlencoded', ...more }, { method: 'POST', body: new URLSearchParams({ token: one, next }).toString() })
const cookieOf = (said: Awaited<ReturnType<typeof come>>) => String([said.headers['set-cookie']].flat()[0] ?? '').split(';')[0]!
const who = async (cookie: string) => JSON.parse((await team.get('/api/hello', { cookie })).body).who as string | null

beforeEach(async () => { active = true; vi.stubEnv('HELD_BY', DESK); vi.stubEnv('HELD_AS', 'desk.app.v1/agency'); team = await house({ desk: desk() }, { '/': 'our page' }, (name) => process.env[name]) })
afterEach(async () => { await team.shut(); vi.unstubAllEnvs() })

it('lets the one app frame its pages, and says so to nobody else', async () => {
  const page = await team.get('/')
  expect(page.headers['content-security-policy']).toContain(`frame-ancestors ${DESK}`)
  expect(page.headers['content-security-policy']).not.toContain("frame-ancestors 'none'")
  expect(page.headers['x-frame-options']).toBeUndefined()
  vi.stubEnv('HELD_BY', '')
  const shut = await team.get('/')
  expect(shut.headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(shut.headers['x-frame-options']).toBe('DENY')
})

it('opens the page the app asked for by its address', async () => {
  const said = await team.get('/people/ann?embed=desk&tab=pay')
  expect([said.status, said.headers.location]).toEqual([302, '/?embed=desk#/people/ann?tab=pay'])
  expect((await team.get('/people/ann')).status).toBe(404)
  expect(pageAsked('//evil.example/x?embed=desk')).toBeNull()
  expect(pageAsked('/api/door/leave?embed=desk')).toBeNull()
  expect(pageAsked('/?embed=desk')).toBe('/?embed=desk#/home')
})

it('signs its people in with one word, once, and gives them the job this house knows', async () => {
  team.os.box.put('role', { id: 'lead', name: 'Manager', opens: ['people', 'rota'], parts: {} } as never)
  const one = word({ email: 'mia@example.test', name: 'Mia', jobs: ['manager'], owner: false, n: 1 }), said = await come(one)
  expect([said.status, said.headers.location]).toEqual([303, '/?embed=desk#/people'])
  const id = await who(cookieOf(said)), mia = team.os.box.one('person', id!)
  expect(mia).toMatchObject({ name: 'Mia', email: 'mia@example.test', role: 'Manager', access: 'member', roles: ['lead'] })
  const again = await come(one)
  expect([again.status, cookieOf(again)]).toEqual([303, ''])
  // The next word says another job: what they may open follows it.
  team.os.box.put('role', { id: 'chat', name: 'Chatter', opens: ['daily'], parts: {} } as never)
  expect(await who(cookieOf(await come(word({ email: 'mia@example.test', name: 'Mia', jobs: ['Chatter'], owner: false, n: 2 }))))).toBe(id)
  expect(team.os.box.one('person', id!)?.roles).toEqual(['chat'])
  // Two jobs there are two here, and one this house does not know adds nothing.
  await come(word({ email: 'mia@example.test', name: 'Mia', jobs: ['Chatter', 'Stranger', 'Manager'], owner: false, n: 3 }))
  expect(team.os.box.one('person', id!)).toMatchObject({ role: 'Chatter', roles: ['chat', 'lead'] })
})

it('takes nobody for the person who wrote that e-mail on themselves', async () => {
  team.os.box.put('person', { id: 'eve', name: 'Eve', email: 'boss@example.test', team: '', role: '', access: 'member' } as never)
  const boss = await who(cookieOf(await come(word({ email: 'boss@example.test', name: 'Bo', jobs: [], owner: true }))))
  expect(boss).not.toBe('eve')
  expect(team.os.box.one('person', boss!)).toMatchObject({ name: 'Bo', access: 'owner' })
  expect(team.os.box.one('person', 'eve')).toMatchObject({ name: 'Eve', access: 'member' })
})

it('gives nothing to a job this house does not know, a wrong key, or a word from another site', async () => {
  const before = team.os.box.all('person').length
  expect(cookieOf(await come(word({ email: 'x@example.test', name: 'X', jobs: ['Stranger'], owner: false })))).toBe('')
  expect(cookieOf(await come(word({ email: 'x@example.test', name: 'X', jobs: ['Manager'], owner: true }, 'z'.repeat(40))))).toBe('')
  expect((await come(word({ email: 'x@example.test', name: 'X', jobs: ['Manager'], owner: true }), { origin: 'https://evil.example' })).status).toBe(403)
  expect((await come(word({ email: 'x@example.test', name: 'X', jobs: ['Manager'], owner: true }), { origin: 'null' })).status).toBe(403)
  expect(team.os.box.all('person')).toHaveLength(before)
})

it('is not there at all until the app is named', async () => {
  await team.shut(); vi.stubEnv('HELD_BY', '')
  team = await house({ desk: desk() }, { '/': 'our page' }, (name) => process.env[name])
  expect((await come(word({ email: 'x@example.test', name: 'X', jobs: ['Manager'], owner: true }))).status).toBe(403)
  expect(JSON.parse((await team.get('/api/hello', { cookie: '' })).body).held).toBeUndefined()
})

it('refuses a setting it cannot keep to', () => {
  const env = (by: string, as = 'desk.app.v1/agency') => () => holderOf((name) => (name === 'HELD_BY' ? by : as))
  expect(env(DESK)()).toEqual({ by: [DESK], protocol: 'desk.app.v1', app: 'agency' })
  for (const one of ['http://app.example.test', `${DESK}/`, '*', 'https://*.example.test']) expect(env(one), one).toThrow('HELD_BY')
  expect(env(DESK, 'desk')).toThrow('HELD_AS')
})
