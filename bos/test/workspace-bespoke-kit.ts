import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Made, Person } from '../workspace/src/base/model.ts'

const made: Made = { key: 'ask-key-ask-key-ask-key1', open: true, first: 50, fast: 25, makers: { mo: 1, lea: 2 }, sorts: [{ id: 'cake', name: 'Cake', cents: 4_999, days: 3, sizes: [{ id: 'big', name: 'For 20', cents: 2_500 }] }, { id: 'hem', name: 'A small repair', cents: 1_500, days: 1 }] }
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@example.com`, access: 'member', ...more })
const held = (more: Held = {}): Held => ({
  house: [{ id: 'house', name: 'The workbench', look: 'plain', mode: 'light', currency: 'GBP', zone: 'Europe/London', lang: 'en', ground: '', places: [], me: 'own', made } as House],
  person: [person('own', { access: 'owner' }), person('lea', { boss: 'own' }), person('mo', { boss: 'lea' }), person('bot', { agent: true, boss: 'lea' })], ...more,
})
export const asksFrom = { made, held, box: (more: Held = {}) => new Box(memorySource(), held(more)) }
