// A file in a client's drive that nobody has looked at for 48 hours stands out: once on Home, for whoever looks after that client.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { unopened } from '../workspace/src/client-drive/index.ts'
import { customersAsks } from '../workspace/src/customers/asks.ts'

const HOUR = 3_600_000, ago = (hours: number) => Date.now() - hours * HOUR
const who = (id: string): Person => ({ id, name: id, role: 'Staff', team: 'Shows', email: `${id}@team.test`, access: 'member' })
const client = (id: string, keeper: string) => ({ id, table: 'clients', order: 1, by: 'ann', at: ago(2), made: ago(2), values: { name: id, mail: `${id}@client.test`, who: keeper } })
const file = (id: string, to: string, hours: number, more: object = {}) => ({ id, client: to, path: `${id}.png`, type: 'image/png', size: 1, sha: id, state: 'new', changed: ago(hours), seen: [], by: 'sal', at: ago(hours), ...more })
function agency(me: string) {
  const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
  return { ...held, house: [{ ...held.house![0]!, me }], person: [...held.person!, who('mo'), who('sal')],
    table: [{ id: 'clients', name: 'Clients', one: 'client', icon: 'Users', order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'who', name: 'Looked after by', type: 'person' }], views: [] }],
    row: [client('birch', 'mo'), client('cedar', 'sal')],
    driveitem: [file('old', 'birch', 49), file('older', 'birch', 72), file('fresh', 'birch', 47), file('seen', 'birch', 90, { state: 'reviewed', seen: [{ by: 'mo', at: ago(1) }] }), file('away', 'birch', 90, { state: 'archived' }), file('theirs', 'cedar', 90)],
  } as never as Held
}
const open = (me: string) => new Box({ ...memorySource(), me: () => me } as never, agency(me))
const asks = (box: Box) => customersAsks(box, 'en').filter((one) => one.id.startsWith('unopened '))

it('is a file still new after 48 hours that nobody looked at', () => {
  expect(open('mo').all('driveitem').filter((one) => unopened(one)).map((one) => one.id).sort()).toEqual(['old', 'older', 'theirs'])
})

it('is told once a client, to whoever looks after them and to an owner', () => {
  const box = open('mo')
  expect(asks(box).map((one) => [one.id, one.title, one.href])).toEqual([['unopened birch', '2 files nobody has opened: birch', '#/client-drive/birch']])
  expect(asks(open('sal')).map((one) => one.id)).toEqual(['unopened cedar'])
  expect(asks(open('ann')).map((one) => one.id).sort()).toEqual(['unopened birch', 'unopened cedar'])
})
