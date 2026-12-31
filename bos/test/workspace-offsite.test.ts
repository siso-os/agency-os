// @vitest-environment node
// Off-server backup wiring: nothing loads without BACKUP_STATUS, non-owners see nothing, only a code and a time leave the server,
// daily "needs you" appears on STALE and clears on OK, and a new/updated business carries ops/restore and starts with or without BACKUP_STATUS.
import { execFile, spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { readLock, writeLock } from '../bin/laid.mjs'
import { newOs } from '../bin/new-os.mjs'
import { update } from '../bin/update-os.mjs'
import { asksFor } from '../workspace/src/asks.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openServer } from '../workspace/src/server/start.ts'
import { openWatch, type Telling } from '../workspace/src/server/watch.ts'
import type { Watching } from '../workspace/src/watch/names.ts'
import { isOffsiteRed, publicOffsite, updateOffsite, type OffsiteRaw } from '../workspace/src/watch/offsite.ts'
import { came, folder, open, shutAll, team } from './workspace-ways-kit.ts'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const SCRATCH = join(KIT, 'node_modules/.cache', `offsite-${process.pid}`)
const MINUTE = 60_000
const T0 = Date.UTC(2026, 11, 1, 10)

afterEach(shutAll)
afterAll(() => rmSync(SCRATCH, { recursive: true, force: true }))

describe('offsite server rules', () => {
  it('reads nothing and says there are none when it was not told where the note lies', async () => {
    const { os } = await openServer({ data: folder(), backupStatus: undefined })
    try {
      const ann = await came(os, os.box.all('person').find((one) => one.access === 'owner')!.id)
      expect((await ann.say<{ jobs: { id: string }[] }>('GET', '/api/jobs')).jobs.some((one) => one.id === 'offsite')).toBe(false)
      const watched = await ann.say<Watching>('GET', '/api/watch'); expect([watched.offsite, watched.wrong]).toEqual([{ code: 'NO_TARGET' }, []])
    } finally { await os.close() }
  })
  it('reads the note the timer leaves, and is alarmed when the note grows old, breaks, or is gone', async () => {
    mkdirSync(SCRATCH, { recursive: true }); const note = join(SCRATCH, 'status.json'), leave = (code: string, ago = 0) => writeFileSync(note, JSON.stringify({ ok: code === 'OK', code, line: 'sftp:backup@far.example says so', checkedAt: new Date(Date.now() - ago).toISOString() }))
    leave('OK'); const { os } = await openServer({ data: folder(), backupStatus: note })
    try {
      const ann = await came(os, os.box.all('person').find((one) => one.access === 'owner')!.id), look = async () => { await ann.say('POST', '/api/jobs/offsite'); return (await ann.say<Watching>('GET', '/api/watch')).offsite!.code }
      expect(await look()).toBe('OK'); leave('PRUNE_OVERDUE'); expect(await look()).toBe('PRUNE_OVERDUE'); leave('A_NEW_ONE'); expect(await look()).toBe('ERROR')
      leave('OK', 16 * MINUTE); expect(await look()).toBe('CHECK_STOPPED'); writeFileSync(note, '{"ok":tr'); expect(await look()).toBe('STATUS_UNREADABLE')
      leave('OK'); expect(await look()).toBe('OK'); rmSync(note); expect(await look()).toBe('CHECK_STOPPED')
    } finally { await os.close() }
  })

  it('sends a code and a time, never a path, key, address or a line somebody else wrote, and hides all of it from non-owners', async () => {
    const secret = {
      target: 'sftp:backup@vault-host.example.com:/srv/private/client-99',
      key_file: '/etc/bos-backup/very-secret.key',
      sftp_command: 'ssh -i /root/.ssh/id_private',
      snapshot_id: 'f00dbabe',
      engine: 'sqlite',
      line: 'failed connecting to sftp:backup@vault-host.example.com:/srv/private/client-99 using /etc/bos-backup/very-secret.key',
    }
    let state: OffsiteRaw & Record<string, unknown> = {
      ok: true,
      code: 'OK',
      checkedAt: new Date(T0 - 40_000).toISOString(),
      size: 9_876_543,
      ...secret,
    }
    const os = await open(undefined, {
      first: () => {
        const held = team()
        held.house![0]!.alarms = { backup: 'now' }
        return held
      },
      offsite: () => state,
    })
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')

    await ann.say('POST', '/api/jobs/offsite')
    const okWatch = await ann.say<Watching>('GET', '/api/watch')
    expect(Object.keys(okWatch.offsite!).sort()).toEqual(['at', 'code'])
    expect(okWatch.offsite).toEqual({ code: 'OK', at: T0 - 40_000 })

    // Transition to UNREACHABLE with leaking target/key/line.
    state = { ok: false, code: 'UNREACHABLE', ...secret }
    await ann.say('POST', '/api/jobs/offsite')
    const badWatch = await ann.say<Watching>('GET', '/api/watch')
    expect(Object.keys(badWatch.offsite!).sort()).toEqual(['at', 'code'])
    expect(badWatch.offsite!.code).toBe('UNREACHABLE')

    const dumped = JSON.stringify(badWatch) + JSON.stringify(os.box.all('notice'))
    for (const leaked of ['vault-host', 'client-99', 'very-secret', 'id_private', 'f00dbabe', '/etc/bos-backup']) {
      expect(dumped).not.toContain(leaked)
    }

    // Non-owner wall: 403 on /api/watch and /api/jobs, and /api/all holds no offsite notice.
    expect((await bob.ask('GET', '/api/watch')).status).toBe(403)
    expect((await bob.ask('GET', '/api/jobs')).status).toBe(403)
    const bobAll = await bob.say<{ held: Held }>('GET', '/api/all')
    expect((bobAll.held.notice ?? []).filter((one) => one.wrong?.includes('offsite'))).toEqual([])
    const bobBox = new Box(memorySource(), bobAll.held)
    bobBox.me = 'bob'
    expect(asksFor('en').settings(bobBox)).toEqual([])
  })

  it('adds one "needs you" row for the owner only when a copy that WAS arriving stops, and removes it when the next copy arrives', async () => {
    let raw: OffsiteRaw = { ok: false, code: 'NO_TARGET' }
    const os = await open(undefined, {
      first: () => {
        const held = team()
        held.house![0]!.alarms = { backup: 'now' }
        return held
      },
      offsite: () => raw,
    })
    const ann = await came(os, 'ann')
    const ownerAsks = async (lang: 'en' | 'vi' = 'en') => {
      const { held } = await ann.say<{ held: Held }>('GET', '/api/all')
      const box = new Box(memorySource(), held)
      box.me = 'ann'
      return asksFor(lang).settings(box)
    }

    // NO_TARGET: no alarm, no "needs you" row.
    await ann.say('POST', '/api/jobs/offsite')
    expect((await ann.say<Watching>('GET', '/api/watch')).wrong).toEqual([])
    expect(await ownerAsks()).toEqual([])

    // NO_SNAPSHOTS before any copy has arrived: still no alarm.
    raw = { ok: false, code: 'NO_SNAPSHOTS' }
    await ann.say('POST', '/api/jobs/offsite')
    expect((await ann.say<Watching>('GET', '/api/watch')).wrong).toEqual([])
    expect(await ownerAsks()).toEqual([])

    // Copy arrives (OK): quiet, no alarm.
    raw = { ok: true, code: 'OK', checkedAt: new Date(T0 - 40_000).toISOString() }
    await ann.say('POST', '/api/jobs/offsite')
    expect((await ann.say<Watching>('GET', '/api/watch')).offsite).toEqual({ code: 'OK', at: T0 - 40_000 })
    expect(await ownerAsks()).toEqual([])

    // Copy stops arriving (STALE): one row appears in "needs you" in EN and VI.
    raw = { ok: false, code: 'STALE', checkedAt: new Date(T0 - 10 * MINUTE).toISOString() }
    await ann.say('POST', '/api/jobs/offsite')
    expect((await ann.say<Watching>('GET', '/api/watch')).wrong.map((one) => one.id)).toContain('offsite')
    const enAsks = await ownerAsks('en')
    expect(enAsks).toHaveLength(1)
    expect(enAsks[0]).toMatchObject({ id: 'offsite', need: 'late', href: '#/settings/data' })
    const viAsks = await ownerAsks('vi')
    expect(viAsks).toHaveLength(1)
    expect(viAsks[0]!.title).toContain('Bản sao')

    // Next copy arrives (OK): fault clears and "needs you" row goes away by itself.
    raw = { ok: true, code: 'OK', checkedAt: new Date(T0).toISOString() }
    await ann.say('POST', '/api/jobs/offsite')
    expect((await ann.say<Watching>('GET', '/api/watch')).wrong).toEqual([])
    expect(await ownerAsks('en')).toEqual([])
  })

  it('every code but none, the first not yet and all well is an alarm', async () => {
    const keep = sqliteKeep(folder())
    const os = await open()
    os.box.patch('house', 'house', { zone: 'UTC' })
    const told: Telling[] = []
    let raw: OffsiteRaw = { ok: true, code: 'OK', checkedAt: new Date(T0).toISOString() }
    const watch = await openWatch({
      keep,
      box: os.box,
      vault: { get: async () => null },
      offsite: () => raw,
      tell: async (one) => { told.push(one) },
      began: T0,
    })
    try {
      await watch.offsite(T0)
      expect(told).toEqual([])
      for (const code of ['STALE', 'CHECK_STOPPED', 'STATUS_UNREADABLE', 'UNREACHABLE', 'PRUNE_OVERDUE', 'DISK_FULL', 'WRONG_KEY', 'DAMAGED'] as const) {
        raw = { ok: false, code }
        await watch.offsite(T0 + MINUTE)
        expect((await watch.shown(T0 + MINUTE)).wrong.map((one) => one.id)).toContain('offsite')
        expect(publicOffsite(updateOffsite({ ...raw, target: '/secret/path' } as OffsiteRaw))).toEqual({ code })
        expect(isOffsiteRed(code)).toBe(true)
      }
      raw = { ok: true, code: 'OK', checkedAt: new Date(T0 + 2 * MINUTE).toISOString() }
      await watch.offsite(T0 + 2 * MINUTE)
      expect((await watch.shown(T0 + 2 * MINUTE)).wrong).toEqual([])
    } finally {
      await keep.close()
    }
  })
})

describe('new business, update, build and start with and without BACKUP_STATUS', () => {
  it('copies ops/restore on new and update, writes README and prints the two setup lines with no default target', () => {
    mkdirSync(SCRATCH, { recursive: true })
    const appDir = join(SCRATCH, 'cli-biz')
    const cli = spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', join(KIT, 'bos/bin/new-os.mjs'), appDir, '--name', 'Harbour Co'], { encoding: 'utf8' })
    expect(cli.status).toBe(0)
    for (const line of ['sudo node ops/restore/offsite-init.mjs', 'sudo node ops/restore/install-systemd.mjs', '<sftp:user@host:/path|s3:https://endpoint/bucket/prefix>']) {
      expect(cli.stdout).toContain(line)
      expect(readFileSync(join(appDir, 'README.md'), 'utf8')).toContain(line)
    }
    expect(existsSync(join(appDir, 'ops/restore/offsite-status.mjs'))).toBe(true)
    expect(existsSync(join(appDir, 'ops/restore/offsite-init.mjs'))).toBe(true)
    expect(existsSync(join(appDir, 'ops/restore/install-systemd.mjs'))).toBe(true)
    expect(readFileSync(join(appDir, 'Dockerfile'), 'utf8')).toContain('COPY --from=build /app/ops ops')

    // Simulate an older business made before ops/restore traveled with new-os: update-os must add ops/restore/**.
    rmSync(join(appDir, 'ops'), { recursive: true, force: true })
    const lock = readLock(appDir)
    for (const key of Object.keys(lock.files)) if (key.startsWith('ops/')) delete lock.files[key]
    writeLock(appDir, lock)
    const { plan } = update(appDir)
    expect(plan.add).toContain('ops/restore/offsite-status.mjs')
    expect(existsSync(join(appDir, 'ops/restore/offsite-status.mjs'))).toBe(true)
  })

  it('builds, type-checks, and starts cleanly both without and with BACKUP_STATUS using a folder on disk', async () => {
    mkdirSync(SCRATCH, { recursive: true })
    const root = join(SCRATCH, 'built-biz')
    newOs(root, { name: 'Quay Works', noLibrary: true })

    // Type-check by its own tsconfig.
    const tscOut = await new Promise<string>((done) => {
      execFile(process.execPath, [join(KIT, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', root], { maxBuffer: 1 << 24 }, (_, out) => { done(out) })
    })
    expect(tscOut).toBe('')

    // Build SSR server bundle.
    const [{ build }, { default: blocks }, { default: server }] = await Promise.all([
      import('vite'),
      import(/* @vite-ignore */ pathToFileURL(join(root, 'blocks/bos/vite.mjs')).href),
      import(/* @vite-ignore */ pathToFileURL(join(root, 'src/server/dev.mjs')).href),
    ])
    await build({ root, configFile: false, logLevel: 'silent', plugins: [blocks({ icons: 'first' }), server()], build: { ssr: true } })

    const startWith = async (extraEnv: Record<string, string>) => {
      const child = spawn(process.execPath, ['dist-server/start.js'], {
        cwd: root,
        env: { PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1', ...extraEnv },
      })
      let out = ''
      try {
        for await (const chunk of child.stdout) {
          out += String(chunk)
          if (/#\/door\/[\w-]{43}|Open at http/.test(out)) break
        }
        const base = /http:\/\/[\d.:]+/.exec(out)![0]
        const headers: Record<string, string> = { origin: base, 'content-type': 'application/json' }
        let link = /#\/door\/([\w-]{43})/.exec(out)?.[1]
        if (!link) {
          const linkRes = spawnSync(process.execPath, ['dist-server/start.js', 'link'], { cwd: root, env: { PATH: process.env.PATH, ...extraEnv }, encoding: 'utf8' })
          link = /#\/door\/([\w-]{43})/.exec(linkRes.stdout)![1]
        }
        const door = await fetch(`${base}/api/door`, { method: 'POST', headers, body: JSON.stringify({ link, name: 'Ann' }) })
        const signed = { ...headers, cookie: door.headers.get('set-cookie')!.split(';')[0]! }
        const jobs = (await (await fetch(`${base}/api/jobs`, { headers: signed })).json()) as { jobs: { id: string }[] }
        if (jobs.jobs.some((one) => one.id === 'offsite')) {
          await fetch(`${base}/api/jobs/offsite`, { method: 'POST', headers: signed })
        }
        const watch = (await (await fetch(`${base}/api/watch`, { headers: signed })).json()) as Watching
        return { jobs: jobs.jobs.map((one) => one.id), watch }
      } finally {
        child.kill('SIGTERM')
        await new Promise((done) => { if (child.exitCode !== null) done(child.exitCode); else child.on('exit', done) })
      }
    }

    // 1. Without BACKUP_STATUS: no offsite job, calm NO_TARGET.
    const withoutCfg = await startWith({ DATA: join(root, 'data-off') })
    expect(withoutCfg.jobs).not.toContain('offsite')
    expect(withoutCfg.watch.offsite).toEqual({ code: 'NO_TARGET' })

    // 2. With the note the backup's own timer leaves: the owner reads that copies arrive, and nothing of where or how.
    const note = join(SCRATCH, 'far-status.json'), at = Date.now() - 30_000
    writeFileSync(note, JSON.stringify({ ok: true, code: 'OK', line: 'copies in sftp:backup@disk-standin.example.com:/far with /etc/owner.key', checkedAt: new Date(at).toISOString() }))
    const withNote = await startWith({ DATA: join(root, 'data-on'), BACKUP_STATUS: note })
    expect(withNote.jobs).toContain('offsite')
    expect(withNote.watch.offsite).toEqual({ code: 'OK', at })
    expect(JSON.stringify(withNote.watch)).not.toMatch(/disk-standin|owner\.key/)
  })
})
