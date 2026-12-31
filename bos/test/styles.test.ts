// One name, one owner: two folders that style the same class change each other's parts, and neither sees it.
import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { expect, it } from 'vitest'

const src = new URL('../src/', import.meta.url).pathname
/** Every class a style sheet sets on its own (`.bos-x { … }`), without what stands before or after it. A comma inside `:is(…)` starts no new selector. */
const owned = (css: string): string[] => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].map((m) => m[1]!).filter((selector) => !selector.trim().startsWith('@')).flatMap((selector) => selector.split(/,(?![^(]*\))/)).map((one) => /^\s*\.((?:bos|osf)-[a-z0-9-]+)\s*$/.exec(one)?.[1]).filter((name) => name !== undefined)

it('finds a class set on its own, and not one inside another', () => {
  expect(owned('/* .bos-no {} */ .bos-a, .bos-b:hover { x: y } @media print { .bos-c .bos-d { } .bos-e { } }')).toEqual(['bos-a', 'bos-e'])
})
it('takes a list inside :is( ) for one selector, and still sees a class set on its own beside it', () => {
  expect(owned("[data-glow='lit'] :is(.bos-a, .bos-b, [data-lit]) { x: y } :is(.bos-c, .bos-d), .bos-e { x: y }")).toEqual(['bos-e'])
})
it('gives every class one folder', () => {
  const owners = new Map<string, Set<string>>()
  for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.css')))
    for (const name of owned(readFileSync(join(src, file), 'utf8'))) owners.set(name, (owners.get(name) ?? new Set()).add(file.split(sep)[0]!))
  expect([...owners].filter(([, folders]) => folders.size > 1).map(([name, folders]) => `${name}: ${[...folders].join(', ')}`)).toEqual([])
})
