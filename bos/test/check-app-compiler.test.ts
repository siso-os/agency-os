// The compiler `npm run check` takes: the native one wherever an app has it, and a type error is red with each of them.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { checkApp, compilerOf } from '../bin/check-app.mjs'

const home = mkdtempSync(join(tmpdir(), 'check-app-compiler-')), KIT = resolve(import.meta.dirname, '../..')
afterAll(() => rmSync(home, { recursive: true, force: true }))
const put = (path: string, text = '') => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text); chmodSync(path, 0o755); return path }
const typescript = (at: string, version: string) => { put(join(at, 'node_modules/typescript/package.json'), JSON.stringify({ version })); return put(join(at, 'node_modules/.bin/tsc')) }
const native = (at: string) => put(join(at, 'node_modules/@typescript/native/bin/tsc'))

describe('the compiler of the check', () => {
  it('is the native one, nearest first, and tsc when there is none', () => {
    const top = join(home, 'pick'), app = join(top, 'apps/shop'), tsc = typescript(app, '6.0.2')
    expect(compilerOf(app, {})).toEqual([tsc])
    const above = native(top); expect(compilerOf(app, {})).toEqual([process.execPath, above])
    typescript(app, '7.0.2'); expect(compilerOf(app, {})).toEqual([tsc])
    const own = native(app); expect(compilerOf(app, {})).toEqual([process.execPath, own])
    const tsgo = put(join(app, 'node_modules/.bin/tsgo')); expect(compilerOf(app, {})).toEqual([tsgo])
    expect(compilerOf(app, { APP_TSGO_BIN: '/opt/tsgo' })).toEqual(['/opt/tsgo'])
  })

  it.each(['tsc', '@typescript/native'])('a planted type error is red with %s, and green once it is gone', async (which) => {
    const app = join(home, which.replace('/', '-')), modules = join(app, 'node_modules'), real = join(KIT, 'node_modules')
    put(join(app, 'package.json'), '{"name":"planted"}'); put(join(app, 'tsconfig.json'), '{"compilerOptions":{"strict":true,"types":[]},"include":["src"]}')
    mkdirSync(join(modules, '@typescript'), { recursive: true })
    if (which === 'tsc') { mkdirSync(join(modules, '.bin')); symlinkSync(join(real, 'typescript'), join(modules, 'typescript')); symlinkSync(join(real, 'typescript/bin/tsc'), join(modules, '.bin/tsc')) }
    else symlinkSync(join(real, 'typescript'), join(modules, '@typescript/native'))
    expect(compilerOf(app, {})[0]).toBe(which === 'tsc' ? join(modules, '.bin/tsc') : process.execPath)
    const types = async () => (await checkApp(app, { only: ['types'], say: () => {} })).steps.find((one: { id: string }) => one.id === 'types')
    put(join(app, 'src/money.ts'), "export const pence: number = 'ten'\n")
    expect(await types()).toMatchObject({ state: 'fail', names: ['src/money.ts'] })
    put(join(app, 'src/money.ts'), 'export const pence: number = 10\n')
    expect(await types()).toMatchObject({ state: 'pass' })
    expect(existsSync(join(app, 'src/money.js'))).toBe(false)
    expect(JSON.parse(readFileSync(join(app, 'dist/check.json'), 'utf8')).failed).toEqual([])
  })
})
