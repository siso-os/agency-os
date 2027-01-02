// A business in Vietnam keeps what its country needs through an update: transfer codes, carriers, tax numbers and search as people type it.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLock, writeLock } from '../bin/laid.mjs'
import { newOs } from '../bin/new-os.mjs'
import { update } from '../bin/update-os.mjs'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
let home = '', app = ''
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'update-region-')); app = join(home, 'shop') })
afterEach(() => rmSync(home, { recursive: true, force: true }))
const read = (path: string) => readFileSync(join(app, path), 'utf8')
const mounts = () => ({ files: existsSync(join(app, 'packages/vietnam/country-pack.ts')), mounted: existsSync(join(app, 'packages/vietnam/extension.ts')) && read('src/server/with.ts').includes('extensionsHere()'), keys: !read('packages/vn-keys.ts').includes('stub') })
const HAS = { files: true, mounted: true, keys: true }, HAS_NOT = { files: false, mounted: false, keys: false }
/** An app made before the kit wrote down which regional parts it was given. */
const forget = () => { const { packs: _, ...lock } = readLock(app); writeLock(app, lock) }

describe('an update of a business in Vietnam', () => {
  it('keeps the parts for its country', () => {
    newOs(app, { name: 'Tiệm mẫu', lang: 'vi', currency: 'VND', noLibrary: true })
    expect(mounts()).toEqual(HAS)
    const { plan } = update(app)
    expect(plan.drop).toEqual([]); expect(mounts()).toEqual(HAS)
  })
  it('brings them to an app from before they were there, told by the money and language it opened with', () => {
    newOs(app, { name: 'Tiệm mẫu', lang: 'vi', currency: 'VND', vietnamPack: false, noLibrary: true })
    forget(); expect(mounts()).toEqual(HAS_NOT)
    update(app)
    expect(mounts()).toEqual(HAS)
  })
  it('leaves them out where they were switched off, and for an agency that only speaks Vietnamese', () => {
    newOs(app, { name: 'Tiệm mẫu', lang: 'vi', currency: 'VND', vietnamPack: false, noLibrary: true })
    update(app); expect(mounts()).toEqual(HAS_NOT)
    const agency = join(home, 'agency'); newOs(agency, { name: 'Agency', lang: 'vi', shape: 'agency-ops', noLibrary: true }); app = agency
    forget(); update(app); expect(mounts()).toEqual(HAS_NOT)
  })
  it('gives them to nobody else', () => {
    newOs(app, { name: 'Quay', lang: 'en', currency: 'EUR', noLibrary: true })
    forget(); update(app); expect(mounts()).toEqual(HAS_NOT)
  })
})
