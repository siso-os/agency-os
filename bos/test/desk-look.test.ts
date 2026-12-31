// The desk's own look says its colours outright, so the sums of looks.test.ts do not reach them: every word on every ground, day and night.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { contrast, lchOf } from '../src/frame/own-look.ts'

const css = readFileSync(new URL('../src/frame/looks.css', import.meta.url), 'utf8'), block = css.match(/:is\(\[data-look='iris'\]\) \{([\s\S]*?)\n {2}\}/)![1]!
const long = (hex: string) => (hex.length === 4 ? `#${[...hex.slice(1)].map((one) => one + one).join('')}` : hex)
const said = Object.fromEntries([...block.matchAll(/--(?:ref|sys)-([\w-]+): (?:light-dark\((#\w+), (#\w+)\)|(#\w+));/g)].map(([, name, day, night, both]) => [name!, [long(day ?? both!), long(night ?? both!)] as const]))
const PAIRS: [string, string[]][] = [['ink', ['bg', 'panel', 'sunk', 'accent-soft']], ['soft', ['bg', 'panel', 'sunk', 'accent-soft']], ['accent-ink', ['accent']], ['accent-text', ['bg', 'panel', 'sunk', 'accent-soft']],
  ['ok', ['bg', 'panel', 'okbg']], ['warn', ['bg', 'panel', 'warnbg']], ['bad', ['bg', 'panel', 'badbg', 'accent-soft']], ['info', ['bg', 'panel', 'infobg']], ['spark-ink', ['panel', 'spark-tint']]]
it('can be read, day and night', () => {
  const low = PAIRS.flatMap(([word, grounds]) => grounds.flatMap((ground) => ([0, 1] as const).map((side) => [word, ground, side, contrast(lchOf(said[word]![side]), lchOf(said[ground]![side]))] as const))).filter(([, , , ratio]) => ratio < 4.5)
  expect(low).toEqual([])
})
