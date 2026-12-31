// `count(3, 'page|pages')` writes the number itself. A word handed to it with a place for the number says "3 {n} pages" on the screen.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '../workspace/src'), files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((one) => /\.tsx?$/.test(one)).map((name) => ({ name, text: readFileSync(join(SRC, name), 'utf8') }))
describe('a counted word', () => {
  it('leaves the number to count()', () => {
    const holds = new Map<string, Set<string>>()
    for (const { name, text } of files) if (/words/.test(name)) for (const [, key] of text.matchAll(/(\w+): '[^'\n]*\{n\}[^'\n]*'/g)) { const all = holds.get(name) ?? new Set(); all.add(key!); holds.set(name, all) }
    const wrong = files.flatMap(({ name, text }) => {
      const from = new Map([...text.matchAll(/import \{([^}]*)\} from '(\.[^']*words\.ts)'/g)].flatMap(([, what, at]) => what!.split(',').map((one) => [one.trim(), join(dirname(name), at!)] as const)))
      const called = new Map([...text.matchAll(/(\w+) = (use\w+)\(\)/g)].map(([, as, hook]) => [as!, from.get(hook!)] as const))
      return [...text.matchAll(/\bcount\([^()]*(?:\([^()]*\)[^()]*)*, (\w+)\.(\w+)\)/g)].filter(([, as, key]) => holds.get(called.get(as!) ?? '')?.has(key!)).map(([said]) => `${name}: ${said}`)
    })
    expect(wrong).toEqual([])
  })
})
