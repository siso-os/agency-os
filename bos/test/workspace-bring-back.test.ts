// A file with everything, brought back in: what is missing is added, and nothing that is here is written over by an older one.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Held } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { allHere, bringBack, readFile } from '../workspace/src/settings/bring-back.ts'

const open = () => Box.open(memorySource(sample({ me: 'ines', lang: 'en' })), () => { throw new Error('it is there already') })
const out = (box: Box) => JSON.stringify({ workspace: 1, held: Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind)])) })

describe('Bring a file back in', () => {
  it('keeps what was changed since the file was made, adds what is missing, and says how many of each', async () => {
    const box = await open(), old = out(box), [first, second] = box.all('order')
    box.patch('order', first!.id, { who: 'Changed since' }); box.drop('order', second!.id)
    const held = readFile(old)!, all = KINDS.reduce((n, kind) => n + (kind === 'house' ? 0 : (held[kind]?.length ?? 0)), 0)
    const house = structuredClone(box.one('house', 'house')), got = bringBack(box, held)
    expect(box.one('order', first!.id)!.who).toBe('Changed since')
    expect(box.one('order', second!.id)).toBeTruthy()
    expect(got).toEqual({ added: 1, stayed: all - 1 })
    expect(box.one('house', 'house')).toEqual(house)
    expect(bringBack(box, held)).toEqual({ added: 0, stayed: all })
  })
  it('waits for the long lists, which come after the page: until then what is here would look missing', async () => {
    const box = await open(), late = new Set(['order', 'bill']), asked: string[] = []
    const slow = { all: (kind: 'order') => { asked.push(kind); if (late.has(kind)) throw new Promise<void>((done) => { setTimeout(() => { late.delete(kind); done() }, 5) }); return box.all(kind) } }
    await allHere(slow as never); expect(late.size).toBe(0); expect(new Set(asked)).toEqual(new Set(KINDS))
    await expect(allHere({ all: () => { throw new Error('no') } } as never)).rejects.toThrow('no')
  })
  it('takes no other file for one of ours, and passes over what is not a record', async () => {
    for (const text of ['', 'no', '{}', '{"workspace":2,"held":{}}', '{"workspace":1}', '{"workspace":1,"held":"x"}']) expect(readFile(text)).toBeUndefined()
    const box = await open()
    expect(bringBack(box, { order: [null, {}, { id: 7 }], note: 'x' } as unknown as Held)).toEqual({ added: 0, stayed: 0 })
  })
})
