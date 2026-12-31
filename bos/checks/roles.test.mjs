// Roles, on this app's own src/: who may change what is said in one place (src/server/sight.ts) and holds there. Somebody who works here does
// not change the business's settings or make themselves an owner, a guest writes nothing of the business, and an owner may. The kit's, laid down by new-os.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from './hooks.mjs'

const { bare } = await import(app('src/bare.ts'))
const { Box } = await import(app('src/base/box.ts'))
const { memorySource } = await import(app('src/base/browser.ts'))
const { mayWrite } = await import(app('src/server/sight.ts'))

const PERSON = (id, part = {}) => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const open = () => { const held = bare({ name: 'Shop', currency: 'GBP' }, { id: 'ann', name: 'Ann' }); return new Box(memorySource(), { ...held, person: [...held.person, PERSON('bob'), PERSON('gus', { access: 'guest' })] }) }
const may = (box, who, edit) => mayWrite(box, who, edit) === true

test('roles: only an owner changes the settings of the business (src/server/sight.ts)', () => {
  const box = open(), house = box.one('house', 'house'), renamed = { of: 'house', was: house, now: { ...house, name: 'Not the shop' } }
  assert.equal(may(box, 'ann', renamed), true, 'src/server/sight.ts: the owner may not rename the business')
  assert.equal(may(box, 'bob', renamed), false, 'src/server/sight.ts: somebody who works here renamed the business')
  assert.equal(may(box, 'gus', renamed), false, 'src/server/sight.ts: a guest renamed the business')
})

test('roles: nobody makes themselves an owner (src/server/sight.ts)', () => {
  const box = open(), bob = box.one('person', 'bob'), gus = box.one('person', 'gus')
  assert.equal(may(box, 'bob', { of: 'person', was: bob, now: { ...bob, access: 'owner' } }), false, 'src/server/sight.ts: a member made himself an owner')
  assert.equal(may(box, 'gus', { of: 'person', was: gus, now: { ...gus, access: 'member' } }), false, 'src/server/sight.ts: a guest made himself a member')
  assert.equal(may(box, 'ann', { of: 'person', was: bob, now: { ...bob, access: 'owner' } }), true, 'src/server/sight.ts: the owner may not make another an owner')
})

test('roles: somebody who is not in the business changes nothing (src/server/sight.ts)', () => {
  const box = open(), house = box.one('house', 'house')
  assert.equal(may(box, 'nobody', { of: 'house', was: house, now: { ...house, currency: 'USD' } }), false, 'src/server/sight.ts: a stranger changed the currency')
})
