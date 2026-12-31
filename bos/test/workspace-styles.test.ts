// Pages load their styles one after another and keep them, so two pages that give one name two looks break each other for whoever
// has seen both. A module's own class is dressed in that module's stylesheet and nowhere else.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { expect, it } from 'vitest'

const src = join(import.meta.dirname, '../workspace/src')
const sheets = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((one) => one.endsWith('.css')).map((one) => join(src, one))
const selectors = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[{};])\s*([^{};@]+)\{/g)].flatMap((one) => one[1]!.split(/,(?![^(]*\))/)).map((one) => one.trim())

it('no class of one page is dressed by another', () => {
  const alone = new Map<string, Set<string>>(), leads = new Map<string, Set<string>>(), put = (map: Map<string, Set<string>>, key: string, file: string) => map.set(key, (map.get(key) ?? new Set()).add(file))
  for (const file of sheets) for (const one of selectors(readFileSync(file, 'utf8'))) { const name = /^\.(ws-[\w-]+)/.exec(one)?.[1]; if (!name) continue; put(leads, name, relative(src, file)); if (one === `.${name}`) put(alone, name, relative(src, file)) }
  const clash = [...alone].filter(([name, files]) => [...files].some((file) => file !== 'workspace.css') && leads.get(name)!.size > 1).map(([name]) => `${name}: ${[...leads.get(name)!].join(', ')}`)
  expect(leads.size).toBeGreaterThan(200); expect(clash).toEqual([])
})

it('what fades out under the pointer lets the pointer through', () => {
  // At `opacity: 0` it still lies on top, and the button that took its place cannot be pressed.
  const faded = sheets.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/([^{};]*:hover[^{}]*)\{([^}]*\bopacity: 0[;\s][^}]*)/g)]).filter(([, , body]) => !/pointer-events: none|visibility: hidden/.test(body!)).map(([, one]) => one!.trim())
  expect(faded).toEqual([])
})
