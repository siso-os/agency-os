// An agency's client who has gone silent: ten days with no post, file, message or call, and whoever looks after them finds it on Home.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { customersAsks } from '../workspace/src/customers/asks.ts'

const DAY = 86_400_000, ago = (days: number) => Date.now() - days * DAY - 3_600_000
const who = (id: string): Person => ({ id, name: id, role: 'Staff', team: 'Shows', email: `${id}@team.test`, access: 'member' })
const client = (id: string, keeper: string, made = 60, state = 'active') => ({ id, table: 'clients', order: 1, by: 'ann', at: ago(made), made: ago(made), values: { name: id, mail: `${id}@client.test`, who: [keeper], state } })
function agency(more: Partial<Held> = {}) {
  const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
  return { ...held, person: [...held.person!, who('mo'), who('sal')],
    table: [{ id: 'clients', name: 'Clients', icon: 'Users', order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'who', name: 'Keeper', type: 'person', many: true }, { id: 'state', name: 'Status', type: 'choice', options: [{ id: 'active', name: 'Active' }, { id: 'paused', name: 'Paused' }] }] }],
    row: [client('silent', 'mo'), client('posted', 'mo'), client('rung', 'mo'), client('filed', 'mo'), client('new', 'mo', 3), client('paused', 'mo', 60, 'paused'), client('theirs', 'sal')],
    clientpost: [{ id: 'p1', client: 'posted', account: 'a', form: 'video', words: 'x', state: 'published', on: ago(2), by: 'mo', at: ago(2) }, { id: 'p2', client: 'silent', account: 'a', form: 'video', words: 'x', state: 'published', on: ago(11), by: 'mo', at: ago(11) }, { id: 'p3', client: 'silent', account: 'a', form: 'video', words: 'next', state: 'idea', by: 'mo', at: ago(1) }],
    driveitem: [{ id: 'd1', client: 'filed', path: 'a.png', by: 'mo', at: ago(4) }],
    call: [{ id: 'c1', to: 'rung', name: 'rung', why: 'x', how: 'spoke', by: 'mo', at: ago(1) }, { id: 'c2', to: 'silent', name: 'silent', why: 'x', how: 'missed', by: 'mo', at: ago(1) }],
    ...more } as never as Held
}
const quiet = (held: Held, me: string) => customersAsks(new Box({ ...memorySource(), me: () => me } as never, { ...held, house: [{ ...held.house![0]!, me }] }), 'en').filter((one) => one.id.startsWith('quiet ')).map((one) => one.id.slice(6)).sort()

it('tells whoever looks after a client that they have been silent for ten days, and nobody else', () => {
  expect(quiet(agency(), 'mo')).toEqual(['silent'])
  expect(quiet(agency(), 'sal')).toEqual(['theirs'])
})

it('says nothing to a business that keeps no work for clients', () => {
  expect(quiet(agency({ clientpost: [], driveitem: [] }), 'mo')).toEqual([])
})

it('says many of them as one thing to do, with who has waited the longest, and names a few one by one', () => {
  const held = agency(), many = (n: number) => customersAsks(new Box({ ...memorySource(), me: () => 'mo' } as never, { ...held, row: [...Array.from({ length: n }, (_, i) => client(`c${i}`, 'mo', 30 + i))], house: [{ ...held.house![0]!, me: 'mo' }] } as never), 'en').filter((one) => one.id.startsWith('quiet'))
  expect(many(2).map((one) => one.title)).toEqual(['Quiet client: c0', 'Quiet client: c1'])
  expect(many(48).map((one) => [one.title, one.line, one.href])).toEqual([['48 clients have gone quiet', 'Longest: c47, 77 days', '#/customers/silent']])
})
