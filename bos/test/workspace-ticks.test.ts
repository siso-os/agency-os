// A tick is painted with the colour of its own box, light on the colour of the action. The workspace gives every field the ink of the words round it, and a sheet
// above the kit always wins: so whatever is said there about all fields has to leave the ticks and the round choices alone.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

it('no ink of the words round it for a tick or a round choice', () => {
  const kit = read('../ui/css/material.css')
  expect(kit).toMatch(/input\[type='radio'\]\) \{[^}]*color: var\(--sys-ink-on-action\)/); expect(kit).toMatch(/input\[type='radio'\]\)::before \{[^}]*background: currentColor/)
  const inks = [...read('workspace/src/workspace.css').matchAll(/([^{};]*\binput\b[^{}]*)\{[^}]*(?<![-\w])color:\s*inherit/g)].map((one) => one[1]!.trim())
  expect(inks).toHaveLength(1); expect(inks[0]).toContain(`:not([data-own-page] *, [type='radio'], [type='checkbox']:not([role='switch']))`)
})
