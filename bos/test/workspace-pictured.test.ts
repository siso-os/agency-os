// A picture taken with a claim, a visit or a piece has no file record of its own. It was shown to whoever took it and to nobody else: a colleague at the
// workbench, or the mechanic on the road, saw an empty square. Whoever sees the record sees its pictures, and nobody besides.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Kind, Kinds } from '../workspace/src/base/model.ts'
import { isDay } from '../workspace/src/fields/comes.ts'
import { opens, sees } from '../workspace/src/server/sight.ts'

const at = 1, by = 'nobody'
/** One record of each kind that shows pictures. Its picture is `<kind>-pic`. */
const records: { [K in Kind]?: unknown } = {
  claim: { id: 'c', number: 'C-1', who: 'Lan', what: 'Phone', words: 'Broken', photos: ['kept:claim-pic'], state: 'new', by, at },
  errand: { id: 'e', number: 'V-1', who: 'Lan', what: 'Fit it', steps: [], answers: {}, shots: { work: ['kept:other'], before: ['kept:errand-pic'] }, by, at },
  piece: { id: 'p', row: 'r', batch: 'b', code: '1', by, at, own: { is: 'shown', photos: ['kept:piece-pic'], by, at } },
  commission: { id: 'm', number: 'M-1', who: 'Lan', title: 'Ring', words: 'Gold', pics: ['kept:commission-pic'], tries: [], marks: [], steps: [], state: 'asked', key: 'k', by, at },
  saleclaim: { id: 's', channel: 'x', ref: 'S-1', soldAt: 1, amount: 1, currency: 'USD', words: '', proofs: [{ file: 'saleclaim-pic', name: 'a', type: 'image/webp', size: 1, sha: '' }], state: 'submitted', changed: 1, by, at },
}
const world = () => {
  const held = bare({}), owner = held.person![0]!, person = [owner, { ...owner, id: 'other', access: 'member' }, { ...owner, id: 'visitor', access: 'guest' }]
  return { owner: owner.id, box: new Box(memorySource(), { ...held, person, ...Object.fromEntries(Object.entries(records).map(([kind, one]) => [kind, [one]])) } as never) }
}

it.each(Object.keys(records) as Kind[])('a picture on a %s opens for whoever sees it, and for nobody else', (kind) => {
  const { box, owner } = world(), one = records[kind] as Kinds[Kind]
  expect(sees(box, owner, kind, one)).toBe(true)
  for (const who of [owner, 'other', 'visitor']) expect(opens(box, who, `${kind}-pic`), `${who} on a ${kind}`).toBe(sees(box, who, kind, one))
  expect(opens(box, 'visitor', `${kind}-pic`)).toBe(false)
  expect(opens(box, 'absent', `${kind}-pic`)).toBe(false)
  // Part of a name is not the name, and a picture that stands nowhere opens for nobody.
  expect(opens(box, owner, `${kind}-pi`)).toBe(false)
  box.drop(kind, one.id); expect(opens(box, owner, `${kind}-pic`)).toBe(false)
})

it('a day that is not in the calendar is not a day', () => {
  for (const good of ['2026-02-28', '2028-02-29', '2026-12-31', '1970-01-01']) expect(isDay(good), good).toBe(true)
  for (const bad of ['2026-02-30', '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-10', '2026-1-1', '', 20260101, null]) expect(isDay(bad), String(bad)).toBe(false)
})
