// Bedrock's Agent Kit in a made app, with a small Bedrock of its own that takes the same two files as the real one does.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STAMPED, agentKit } from '../bin/agent-kit.mjs'
import { newOs } from '../bin/new-os.mjs'
import { update } from '../bin/update-os.mjs'

let home = ''
const made = (name: string) => { const folder = join(home, name); newOs(folder, { name }); return folder }
const bedrock = (name: string, does: string) => { const at = join(home, name); mkdirSync(join(at, 'bin'), { recursive: true }); writeFileSync(join(at, 'package.json'), '{"type":"module"}'); writeFileSync(join(at, 'bin/siso-kit.ts'), `import { mkdirSync, writeFileSync } from 'node:fs'\nconst [, folder, , name] = process.argv.slice(2)\nconst put = (path, body) => writeFileSync(folder + '/' + path, body)\n${does}`); return at }
beforeAll(() => { home = mkdtempSync(join(tmpdir(), 'agent-kit-')) })
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('the Agent Kit in a made app', () => {
  it('goes in, moves our guide to the map, and an update after it changes nothing', () => {
    const app = made('quay'), guide = readFileSync(join(app, 'AGENTS.md'), 'utf8'), read = (path: string) => readFileSync(join(app, path), 'utf8')
    const kit = bedrock('good', `put('AGENTS.md', name + ' by the kit'); put('.gitignore', 'node_modules/\\n'); put('kit.lock', '{}'); mkdirSync(folder + '/packages/app'); put('packages/app/index.ts', '')`)
    expect(agentKit(app, 'quay', kit)).toContain('Agent Kit is in')
    expect(read('AGENTS.md')).toBe('quay by the kit'); expect(read('MAP.md').startsWith(guide)).toBe(true); expect(existsSync(join(app, 'packages/app'))).toBe(false)
    expect(JSON.parse(read('package.json')).scripts).toMatchObject({ test: 'node blocks/bos/bin/check-foundation.mjs', 'check:fast': expect.stringContaining('npm test') })
    const { plan } = update(app); expect([plan.add, plan.take, plan.drop, plan.keep, plan.both]).toEqual([[], [], [], [], []]); expect(read('AGENTS.md')).toBe('quay by the kit'); expect(read('.gitignore')).toBe('node_modules/\n')
  })
  it('never lets what the business keeps into git, though the kit has a .gitignore of its own', () => {
    const app = join(home, 'quay'); execFileSync('git', ['init', '-q'], { cwd: app }); writeFileSync(join(app, 'data/business.db'), 'x')
    expect(execFileSync('git', ['status', '--short', '--untracked-files=all', 'data'], { cwd: app, encoding: 'utf8' })).toBe('')
  })
  it('is left out with one sentence without a Bedrock, and leaves the app as it was where Bedrock fails half way', () => {
    const app = made('till'), before = ['AGENTS.md', '.gitignore', 'package.json', '.os-kit.json'].map((path) => readFileSync(join(app, path), 'utf8'))
    expect(agentKit(app, 'till', join(home, 'nowhere'))).toMatch(/^Agent Kit was left out: Bedrock is not on this machine[^\n]*$/)
    expect(agentKit(app, 'till', bedrock('bad', `put('AGENTS.md', 'half'); console.error('no room'); process.exit(1)`))).toBe('Agent Kit was left out: Bedrock would not put it in (no room).')
    expect(['AGENTS.md', '.gitignore', 'package.json', '.os-kit.json'].map((path) => readFileSync(join(app, path), 'utf8'))).toEqual(before); expect(existsSync(join(app, 'MAP.md'))).toBe(false); expect(existsSync(join(app, STAMPED))).toBe(false)
  })
})
