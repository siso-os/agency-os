// The bridge between the two families of colour names is in the sheet every app loads, right after the look it reads from, and goes along with a taken part.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { auditTokenBridge } from '../bin/crucible-50-brands.mjs'

const at = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
it('loads after the looks, once', () => {
  const lines = at('kit.css').split('\n').filter((line) => line.startsWith('@import')), looks = lines.indexOf('@import "./src/frame/looks.css";')
  expect(looks).toBeGreaterThan(-1); expect(lines[looks + 1]).toBe('@import "./src/frame/token-bridge.css";'); expect(lines.filter((line) => line.includes('token-bridge'))).toHaveLength(1)
})
it('has no circle and names nothing that is not there', () => { const audit = auditTokenBridge(); expect(audit.cycles).toEqual([]); expect(audit.unresolvedVars).toEqual([]) })
it('goes along with a part an app takes', () => expect(at('bin/take-part.mjs')).toContain("'bos/src/frame/token-bridge.css'"))
