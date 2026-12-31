import { it } from 'vitest'
import assert from 'node:assert/strict'
import { leaked } from '../workspace/src/logins/leak.ts'
import { safely } from '../workspace/src/server/say.ts'

it('rejects a second credential of the same kind, preserving the previous and external exceptions', () => {
  const first = 'gh' + 'p_' + 'a'.repeat(36), next = 'gh' + 'p_' + 'b'.repeat(36)
  const held = { one: () => ({}) } as unknown as Parameters<typeof leaked>[0]
  const changes = [{ by: 'member', was: { body: first }, now: { body: first + ' ' + next } }] as unknown as Parameters<typeof leaked>[1]
  assert.equal(leaked(held, changes), 'GitHub')
  assert.equal(leaked({ one: () => undefined } as unknown as typeof held, changes), undefined)
  assert.equal(leaked(held, [{ ...changes[0]!, now: changes[0]!.was }]), undefined)
})
it('removes an unregistered key from a fault and preserves ordinary text', () => {
  const shape = 'gh' + 'p_' + 'a'.repeat(36)
  assert.ok(!safely(new Error('failed ' + shape)).includes(shape))
  assert.equal(safely('disk full'), 'disk full')
})
