// @vitest-environment node
// Exercise the same Bedrock verdicts against the working door and a single planted regression.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import * as checks from '../bin/verify/app-checks/index.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { plain } from '../workspace/src/found/plain.ts'
import { sample } from '../workspace/src/sample.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { openJobs } from '../workspace/src/server/jobs.ts'
import { checkCopy, sqliteKeep } from '../workspace/src/server/keep.ts'
import { carry, running } from '../workspace/src/server/running.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { AT, Browser, came, edit, folder, named, open, shutAll, stop, team, WORD } from './workspace-ways-kit.ts'

const stores: ReturnType<typeof sqliteKeep>[] = []
function store(data = folder()) {
  const keep = sqliteKeep(data)
  stores.push(keep)
  return keep
}
afterEach(async () => {
  for (const keep of stores.splice(0)) await keep.close()
  await shutAll()
})

function prove(name: string, run: (fault: boolean) => Promise<checks.Verdict>) {
  it.each([false, true])(`${name} (planted fault %s)`, async fault => {
    const verdict = await run(fault)
    expect(verdict.status, verdict.found).toBe(fault ? 'broken' : 'held')
  }, 35_000)
}

prove('private settings stay with their member', async fault => {
  const os = await open()
  const members = { owner: await came(os, 'bob'), other: await came(os, 'cy'), nobody: new Browser(os) }
  return checks.anotherAccountIsRefused({
    async make(account) {
      const id = account === 'owner' ? 'bob' : 'cy'
      const person = os.box.one('person', id)!
      const result = await members[account].put(edit('person', person, { ...person, personal: { 'app.mode': { v: 1, value: 'dark' } } }))
      if (result.status !== 200) throw Error(String(result.why))
      return id
    },
    async read(as, id) {
      const reader = fault && as === 'other' && id === 'bob' ? members.owner : members[as]
      const { held } = await reader.say<{ held?: Held }>('GET', '/api/all')
      return held?.person?.find(person => person.id === id)?.personal?.['app.mode']?.value === 'dark'
    },
  })
})

prove('revocation survives reopening SQLite', async fault => {
  let os = await open()
  return checks.signedOutStaysOut({
    async signIn() { return JSON.stringify([...(await came(os, 'ann')).jar]) },
    async opens(cookie) { const browser = new Browser(os); browser.jar = new Map(JSON.parse(cookie)); return await browser.who() === 'ann' },
    async signOut(cookie) { if (!fault) await new Browser(os).ask('POST', '/api/door/leave', undefined, { cookie: Array.from(new Map(JSON.parse(cookie)), ([k, v]) => `${k}=${v}`).join('; ') }) },
    async restart() { await stop(os); os = await open(os.data) },
  })
})

prove('rate limits recognise the usual device', async fault => {
  const os = await open()
  await named(os, 'ann')
  return checks.strangersCannotLockTheOwnerOut({
    account: { name: 'ann', password: WORD },
    async signIn(name, password, device) {
      const browser = new Browser(os, device.from)
      if (device.kept && !fault) browser.jar = new Map(JSON.parse(device.kept))
      const result = await browser.enter(name, password)
      return { ok: result.who === name, kept: JSON.stringify([...browser.jar]) }
    },
  })
})

prove('only a complete business backup restores', async fault => {
  const os = await open(), check = join(folder(), 'try.db')
  async function copy(keep: ReturnType<typeof sqliteKeep>) {
    const file = join(folder(), 'copy.db')
    await keep.backup(file)
    return readFileSync(file)
  }
  return checks.emptyBackupIsRefused({
    real: () => copy(os.keep), fresh: () => copy(store()),
    async passes(bytes) {
      if (fault) return bytes.byteLength > 0
      writeFileSync(check, bytes)
      checkCopy(check)
      return true
    },
  })
})

prove('photos lose their location', fault => checks.publishedPhotoHasNoPlace({
  async publish(photo) { return fault ? photo : plain(photo, 'image/jpeg') },
}))

async function forward(request: Request, at: string) {
  const wire = await running({ at }).whole.wire(request, null)
  return wire instanceof Response ? wire : carry(wire, request)
}
prove('the front keeps its credentials', fault => checks.frontKeepsItsOwnSecrets({
  cookies: { bos4600: 'private-session', bos4600k: 'private-device', bosChallenge: 'private-challenge', cp_sess: 'private-portal' },
  headers: { authorization: 'Bearer front-only' },
  forward: fault ? (request, at) => fetch(at, { headers: request.headers }) : forward,
}))
prove('a silent upstream releases its caller', fault => checks.deadServiceDoesNotHoldTheCaller({
  forward: fault ? (request, at) => fetch(at + new URL(request.url).pathname) : forward,
}, fault ? 1000 : 20_000))

prove('two workers respect the same lease', async fault => {
  const data = folder(), limitMs = 60_000
  return checks.longWorkIsNotStartedTwice({
    limitMs,
    async start(server, now, work) {
      const keep = store(fault && server === 'second' ? folder() : data)
      const jobs = await openJobs({ keep, jobs: [{ id: 'daily', every: limitMs, most: limitMs, run: work }], tell() {} })
      await jobs.look(now)
    },
  })
})

prove('a raced or retried enquiry is saved once', async fault => {
  const os = await open(folder(), { first: () => sample() })
  const site = os.box.all('site').find(one => one.kind === 'front')!
  let lose = false
  return checks.oneKeyOneWrite({
    count: async () => os.box.all('turn').length,
    loseNextAnswer() { lose = true },
    async write(key, words) {
      const body = new URLSearchParams({ name: 'Test', reach: 'test@home.test', words, once: fault ? crypto.randomUUID() : key })
      const reply = await os.fetch(new Request(`${AT}/o/${site.key}/ask`, { method: 'POST', headers: { origin: AT }, body }), '192.0.2.1')
      if (reply.status >= 400) throw Error(String(reply.status))
      if (lose) { lose = false; throw Error('reply lost') }
    },
  })
})

prove('the outbound queue never blindly repeats delivery', fault => checks.unknownOutcomeIsNotResent({
  async start(service) {
    const held = team(), box = new Box(memorySource(), { ...held, house: held.house!.map(one => ({ ...one, zone: 'UTC' })) })
    let now = Date.UTC(2030, 0, 1, 12)
    const send = await openSend({
      box, keep: store(), address: AT,
      vault: { get: async () => ({ token: 'local-test', chat: '42' }), list: async () => [] },
      async fetch(_, init) {
        const message = { text: JSON.parse(String(init?.body)).text as string }
        try { await service(message) } catch (error) {
          if (fault) await service(message)
          throw error
        }
        return Response.json({ ok: true, result: { message_id: 7 } })
      },
    })
    await send.setRules({ ...USUAL, on: { ...USUAL.on, telegram: true } }, 0)
    return {
      async send(words) { await send.add({ once: 'ready', way: 'telegram', to: 'team', head: 'Shop', words, kind: 'notice', by: 'ann', alone: true }, now) },
      async run() { await send.look(() => now); now += 86_400_000 },
    }
  },
}))
