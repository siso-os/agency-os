// A colour, size or corner that is asked for by a name nobody gave is nothing at all: no error, no warning, and the words that should be red are not. So every
// `var(--sys-…)` without a second choice is read here, and its name has to stand somewhere.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { expect, it } from 'vitest'

const home = join(import.meta.dirname, '../..'), bare = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '')
/** Names a file gives: `--sys-x: …` in a style sheet, `'--sys-x': …` or `setProperty('--sys-x', …)` in code. */
const given = (text: string) => [...bare(text).matchAll(/(?<!var\(\s*)(--sys-[a-z0-9-]+)['"`]?\]?\s*(?::|,(?=[^)]*\)))/g)].map((one) => one[1]!)
/** Names it asks for with nothing to fall back on. */
const asked = (text: string) => [...bare(text).matchAll(/var\((--sys-[a-z0-9-]+)\s*\)/g)].map((one) => one[1]!)

it('tells a name that is given from one that is only asked for', () => {
  expect(given("--sys-a: 1px; color: var(--sys-b); /* --sys-c: 2px */ { '--sys-d': x } setProperty('--sys-e', y) var(--sys-f, red)")).toEqual(['--sys-a', '--sys-d', '--sys-e'])
  expect(asked('color: var(--sys-b); fill: var(--sys-f, red); /* var(--sys-c) */ inset: var( --sys-g )')).toEqual(['--sys-b'])
})
it('every name that is asked for is given', () => {
  const files = ['ui/tokens', 'ui/css', 'ui/src', 'bos/src', 'bos/workspace/src'].flatMap((folder) => readdirSync(join(home, folder), { recursive: true, encoding: 'utf8' }).filter((one) => /\.(css|tsx?)$/.test(one) && !/\.(test|spec)\./.test(one)).map((one) => join(home, folder, one)))
  const texts = files.map((file) => [relative(home, file), readFileSync(file, 'utf8')] as const).filter(([, text]) => text.includes('--sys-')), names = new Set(texts.flatMap(([, text]) => given(text)))
  expect(names.size).toBeGreaterThan(90)
  const lost: Record<string, string[]> = {}
  for (const [file, text] of texts) for (const name of new Set(asked(text))) if (!names.has(name)) (lost[name] ??= []).push(file)
  for (const some of Object.values(lost)) some.sort()
  expect(lost).toEqual({})
})
