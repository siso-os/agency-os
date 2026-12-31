// The pictures the OS shows itself are the UI Hub's own, byte for byte, under the same ids (src/taken-art/take.mjs).
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TAKEN_ART, takenArt } from '../src/taken-art/index.ts'
import { STILLS } from '../src/taken-art/stills.ts'
import { wanted, wrong } from '../src/taken-art/take.mjs'

const read = (path: string) => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
const HUB = '../../../ui/art/index.json'

describe('taken art', () => {
  it('has a picture for every id, and an id for every picture', () => {
    expect(takenArt('art:clay/wallet')?.shows).toContain('wallet')
    expect(new Set(TAKEN_ART.map((one) => one.id)).size).toBe(TAKEN_ART.length)
  })
  it('offers every clay thing as a cover, and none that is gone', () => {
    expect(STILLS.map((one) => `art:clay/${one.name}`).sort()).toEqual(TAKEN_ART.filter((one) => one.id.startsWith('art:clay/')).map((one) => one.id).sort())
    for (const one of STILLS) expect(one.url).toBe(takenArt(`art:clay/${one.name}`)!.url)
  })
  it.runIf(existsSync(fileURLToPath(new URL(HUB, import.meta.url))))('is what the hub holds today', () => {
    expect(wrong(read(HUB), read('../src/taken-art/list.json'))).toEqual([])
  })
  it('never takes a picture with our mark on it', () => {
    const art = { items: [{ id: 'art:a/b', set: 'a', name: 'b', mark: true, files: {} }] }
    expect(() => wanted(art, ['art:a'])).toThrow('carries our mark')
    expect(() => wanted(art, ['art:x/y'])).toThrow('not in the hub')
  })
})
