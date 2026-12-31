// ui/css/sources.css: the @source lines a host's Tailwind 4 stylesheet imports so it finds the kit's classes. Tailwind
// skips a git-ignored folder unless an @source names that folder, and a partner keeps the release in a git-ignored
// blocks/ folder, so the file names the folders themselves, each relative to the file. Each block that is here must
// hold its named folder with a screen (.tsx) in it; the kit's own src is one of them.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const cssDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../css')
const file = path.join(cssDir, 'sources.css')
const sources = existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/^@source "([^"]+)";/gm)].map((m) => m[1]!) : []

function hasTsx(dir: string): boolean {
  return readdirSync(dir, { withFileTypes: true }).some((entry) => entry.name !== 'node_modules' && entry.name !== 'test'
    && (entry.isDirectory() ? hasTsx(path.join(dir, entry.name)) : entry.name.endsWith('.tsx')))
}

describe('ui/css/sources.css', () => {
  it('exists and names the kit\'s own src', () => {
    expect(existsSync(file)).toBe(true)
    expect(sources).toContain('../src')
  })

  it('names only folders that hold a .tsx, relative to itself; a block this checkout does not hold is skipped', () => {
    expect(sources.length).toBeGreaterThan(0)
    for (const source of sources) {
      expect(path.isAbsolute(source), source).toBe(false)
      expect(source, `${source} names a folder, not a glob`).not.toMatch(/[*{}]/)
      const dir = path.resolve(cssDir, source)
      // A partner may fetch some blocks and not others. A block that is not there is not this checkout's to test;
      // one that is there must hold the folder named for it.
      if (!existsSync(path.dirname(dir))) continue
      expect(existsSync(dir) && statSync(dir).isDirectory(), `${source} is not a folder`).toBe(true)
      expect(hasTsx(dir), `${source} holds no .tsx`).toBe(true)
    }
  })

  it('names each folder once', () => {
    expect(new Set(sources).size).toBe(sources.length)
  })
})
