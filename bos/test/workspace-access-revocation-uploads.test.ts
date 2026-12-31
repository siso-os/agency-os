// Synthetic workspace, real SQLite store, request handlers, cookies and indexed queries.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkSettings } from '../workspace/src/hands/settings.ts'
import type { Held, Role } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { streamUpload, uploadPolicy, wayUp, type UploadCaps } from '../workspace/src/base/upload.ts'
import { running } from '../workspace/src/server/running.ts'
import { front } from '../workspace/src/server/front.ts'
import { purposeUploads } from '../workspace/src/server/purpose-upload.ts'
import { recordsFor } from '../workspace/src/server/requests.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { AT, Browser, KEY, WORD, came, edit, folder, linkOf, open, shutAll, stop, team, twoStep } from './workspace-ways-kit.ts'

afterEach(shutAll)

function clients(): Held {
  const held = team(), made = { by: 'bob', at: 1 }, all = { sees: 'all' as const }
  const role: Role = { ...made, id: 'restricted', name: 'Team', order: 0, icon: '', opens: ['tables', 'customers', 'orders', 'money', 'inbox', 'talk'],
    parts: { customers: all, orders: all, bills: all }, tables: { clients: { sees: 'own' } } }
  const cases = ['direct', 'ours', 'other', 'empty', 'unknown', 'peer']
  const assignments = ['bob', '@east', '@west', [], ['bob', '@missing'], 'cy']
  const paper = (id: string) => ({ ...made, number: id, who: 'Client ' + id, currency: 'USD', lines: [], state: 'draft' as const })
  return {
    ...held,
    house: [{ ...held.house![0]!, teams: [{ id: 'east', name: 'East', tone: 'ok' }, { id: 'west', name: 'West', tone: 'info' }] }],
    person: held.person!.map(p => p.id === 'bob' || p.id === 'cy' ? { ...p, team: 'East', roles: [p.id === 'bob' ? role.id : 'full'] } : p),
    role: [role, { ...role, id: 'full', tables: { clients: all } }],
    table: [{ ...made, id: 'clients', name: 'Clients', one: 'Client', icon: '', order: 1, views: [],
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'rep', name: 'Assigned', type: 'person' }],
      assignment: { field: 'rep', teamScoped: true, unassigned: true } }],
    row: cases.map((id, order) => ({ ...made, id, table: 'clients', order, made: 1, maker: 'bob', values: { name: 'Client ' + id, rep: assignments[order] } })),
    order: cases.map(row => ({ ...paper(row), row, id: 'sale-' + row, whose: 'bob', steps: [] })),
    bill: cases.map(row => ({ ...paper(row), id: 'bill-' + row, order: 'sale-' + row, tax: '', way: 'in', sent: '', due: '' })),
    thread: cases.map(row => ({ ...made, row, id: 'chat-' + row, wire: 'web', who: { name: row }, read: {}, state: 'open', whose: 'bob', made: 1 })),
    turn: cases.map(row => ({ ...made, id: 'note-' + row, thread: 'chat-' + row, way: 'note', words: row })),
    remark: cases.map(row => ({ ...made, id: 'remark-' + row, on: { of: 'row', id: row }, words: row })),
    room: [{ id: 'open', name: 'Common', kind: 'room', people: ['bob'], order: 0, read: {} }],
    message: cases.map(row => ({ ...made, id: 'message-' + row, room: 'open', marks: {}, words: row, carries: { of: 'bill', id: 'bill-' + row } })),
  }
}

describe('team client assignments', () => {
  it('allows the owner to configure strict assignments through business settings', () => {
    const settings = (teamScoped: unknown) => ({
      version: 1, business: { name: 'Studio', kind: 'Agency', currency: 'USD' }, packs: { vietnam: false, shop: false },
      roles: [{ id: 'team', name: 'Team', opens: ['tables'], tables: { clients: { sees: 'own' } } }],
      tables: [{ id: 'clients', name: 'Clients', fields: clients().table![0]!.fields, assignment: { field: 'rep', teamScoped } }],
    })
    expect(() => checkSettings(settings(true))).not.toThrow()
    expect(() => checkSettings(settings('yes'))).toThrow(/teamScoped/)
  })

  it('intersects broad rights with client scope in lists, direct reads, history, replies and search', async () => {
    const first = clients()
    first.bill!.push({ ...first.bill![0]!, id: 'mixed', row: 'other' })
    first.message!.push({ ...first.message![0]!, id: 'reply', under: 'message-other' })
    first.order!.push({ ...first.order![0]!, id: 'orphan', row: 'missing' })
    const os = await open(undefined, { first: () => first }), bob = await came(os, 'bob')
    const direct = recordsFor(os.box, 'bob', false)
    for (const [kind, prefix] of [['row', ''], ['order', 'sale-'], ['bill', 'bill-'], ['thread', 'chat-'], ['turn', 'note-'], ['remark', 'remark-'], ['message', 'message-']] as const) {
      const page = await bob.say<{ rows: { id: string }[]; total: number }>('GET', '/api/k/' + kind)
      expect(page.status, kind).toBe(200)
      expect(page.rows.map(r => r.id).sort(), kind).toEqual([prefix + 'direct', prefix + 'ours'])
      expect(page.total, kind).toBe(2)
      expect(direct.one(kind, prefix + 'ours')?.id).toBe(prefix + 'ours')
      for (const id of ['other', 'empty', 'unknown', 'peer']) expect(direct.one(kind, prefix + id)).toBeUndefined()
      for (const id of ['ann', 'cy']) expect(recordsFor(os.box, id, false).one(kind, prefix + 'other')?.id).toBe(prefix + 'other')
    }
    expect(await (await bob.ask('GET', '/api/steps/other')).json()).toEqual([])
    const search = async (q: string) => (await bob.say<{ hits: { id: string }[] }>('GET', '/api/find?q=' + q)).hits.map(h => h.id)
    expect(await search('ours')).toEqual(expect.arrayContaining(['ours', 'bill-ours', 'sale-ours']))
    for (const q of ['other', 'empty', 'unknown', 'peer']) expect(await search(q)).toEqual([])
    const page = await bob.say<{ nextCursor: string }>('GET', '/api/k/order?limit=1')
    expect(page.nextCursor).toBeTruthy()
    const client = os.box.one('row', 'ours')!
    await os.write('ann', [edit('row', client, { ...client, values: { ...client.values, rep: '@west' } })])
    expect((await bob.ask('GET', '/api/k/order?cursor=' + encodeURIComponent(page.nextCursor))).status).toBe(400)
    expect(await search('ours')).toEqual([])
    expect(direct.one('message', 'message-ours')).toBeUndefined()
  })
})

describe('leaving ends all ways in', () => {
  it('withdraws both sessions, trusted browsers, links, codes and grants even after reopening and rejoining', async () => {
    const os = await open(), { one, codes } = await twoStep(os, 'bob'), second = new Browser(os), ann = await came(os, 'ann')
    expect((await second.enter('bob', WORD, codes[0])).status).toBe(200)
    const link = await linkOf(os, 'bob'), bob = os.box.one('person', 'bob')!, secrets = os.keep.secrets
    expect(await secrets.list('known/bob/')).toHaveLength(2)
    for (const [key, value] of Object.entries({ 'app/grant': { id: 'grant', person: 'bob' }, 'apptoken/access': { grant: 'grant' },
      'phone/test': { person: 'bob' }, 'passkey/bob/key': {}, 'sso/bob/code': {}, 'recovery/bob': {}, 'device/bob/id': {}, 'gcal/oauth/token/google-calendar/bob': {}, 'gcal/sync/google-calendar/bob': {}, 'gcal/cal/bob': {}, 'gcal/cal/other-bob': {} })) await secrets.put(key, JSON.stringify(value))
    expect((await ann.put(edit('person', bob, { ...bob, left: 123 }))).status).toBe(200)
    for (const browser of [one, second]) expect((await browser.ask('GET', '/api/all')).status).toBe(401)
    expect((await second.say('POST', '/api/door/look', { link })).status).toBe(403)
    expect((await second.say('POST', '/api/door', { link })).status).toBe(403)
    expect((await ann.say('POST', '/api/invite', { person: 'bob' })).status).toBe(403)
    const inactive = await linkOf(os, 'bob')
    expect((await second.say('POST', '/api/door', { link: inactive })).status).toBe(403)
    expect((await ann.ask('GET', '/api/all')).status).toBe(200)
    expect((await secrets.list('session/')).map(([, raw]) => JSON.parse(raw).person)).toEqual(['ann'])
    for (const key of ['known/bob/', 'word/bob', 'step/bob', 'link/', 'phone/test', 'passkey/bob/', 'sso/bob/', 'device/bob/', 'recovery/bob', 'app/grant', 'apptoken/access']) expect(await secrets.list(key), key).toEqual([])
    expect((await secrets.list('gcal/')).map(([key]) => key)).toEqual(['gcal/cal/other-bob'])
    expect((await second.enter('bob', WORD, codes[1])).status).toBe(403)
    await stop(os)
    const next = await open(os.data), replay = new Browser(next)
    replay.jar = one.jar
    await next.write('ann', [edit('person', next.box.one('person', 'bob')!, bob)])
    expect((await replay.ask('GET', '/api/all')).status).toBe(401)
    expect((await replay.say('POST', '/api/door', { link })).status).toBe(403)
    expect((await replay.say('POST', '/api/door', { link: inactive })).status).toBe(403)
    expect((await replay.enter('bob', WORD, codes[1])).status).toBe(403)
    expect(await (await came(next, 'bob')).who()).toBe('bob')
  })

  it('invalidates a company sign-in challenge and the associated trusted device across rehire', async () => {
    const app = running({ at: 'https://provider.test', login: { signIn: '/login', current: '/me', cookie: 'sid', device: 'device',
      second: { path: '/verify', cookie: 'pending', field: 'pin' } } })
    const os = await open(undefined, { own: { company: { open: app, whole: app.whole } } })
    const browser = new Browser(os), seen: (string | null)[] = []
    const fetchOther = globalThis.fetch
    let challenge = false
    vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
      if (url.origin !== 'https://provider.test') return fetchOther(url, init)
      if (url.pathname === '/me') return Response.json({ username: 'staff' })
      seen.push(new Headers(init.headers).get('cookie'))
      const headers = new Headers()
      if (challenge) headers.append('set-cookie', 'pending=sample')
      else {
        headers.append('set-cookie', 'sid=sample')
        headers.append('set-cookie', 'device=example')
      }
      return new Response(null, { headers })
    })
    try {
      const signed = await browser.enter('staff', WORD)
      expect(signed.status).toBe(200)
      const person = os.box.one('person', signed.who)!
      challenge = true
      expect((await browser.enter('staff', WORD)).code).toBe(true)
      expect(seen.at(-1)).toBe('device=example')
      await os.write('ann', [edit('person', person, { ...person, left: 99 })])
      expect(await os.keep.secrets.list('app-ticket/')).toEqual([])
      expect((await browser.ask('GET', '/api/all')).status).toBe(401)
      expect((await browser.enter('staff', WORD)).status).toBe(403)
      await os.write('ann', [edit('person', os.box.one('person', person.id)!, person)])
      expect((await browser.enter('staff', WORD, '123456')).status).toBe(403)
      expect((await browser.enter('staff', WORD)).code).toBe(true)
      expect(seen).toEqual([null, 'device=example', null])
    } finally { vi.unstubAllGlobals() }
  })

  it('turns somebody who left away where the host says who is asking', async () => {
    const os = await open(undefined, { who: (request) => request.headers.get('x-who') }), ask = (path: string) => os.fetch(new Request(AT + path, { headers: { 'x-who': 'bob' } }), '10.0.0.1').then((one) => one.status)
    expect(await ask('/api/all')).toBe(200)
    os.box.patch('person', 'bob', { left: 1 }); await os.box.settled()
    for (const path of ['/api/all', '/api/follow', '/api/apps']) expect(await ask(path), path).toBe(401)
  })

  it('rolls back the person change and session deletion together when the store refuses a deletion', async () => {
    const os = await open(), bob = await came(os, 'bob'), person = os.box.one('person', 'bob')!
    await os.keep.beside(run => { run("CREATE TEMP TRIGGER refuse BEFORE DELETE ON secrets WHEN old.key GLOB 'session/*' BEGIN SELECT RAISE(ABORT, 'rollback'); END") })
    await expect(os.write('ann', [edit('person', person, { ...person, left: 12 })])).rejects.toThrow()
    expect((await os.keep.all()).held.person!.find(p => p.id === 'bob')?.left).toBeUndefined()
    expect(await bob.who()).toBe('bob')
  })

  it('withholds a response that was authenticated before departure', async () => {
    const os = await open(), bob = await came(os, 'bob'), person = os.box.one('person', 'bob')!
    const request = new Request(AT + '/api/all', { headers: { cookie: 'bos=' + bob.jar.get('bos') } })
    const { said } = await front(request, {}, { shown: async () => new Response(), others: async req => {
      const response = await os.fetch(req)
      expect(response.status).toBe(200)
      await os.write('ann', [edit('person', person, { ...person, left: 12 })])
      return response
    } })
    expect(said.status).toBe(401)
  })
})

const MiB = 1024 * 1024
const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109])
const video = () => uploadPolicy('video', 'film.mp4', 'video/mp4')
describe('purpose-specific files', () => {
  it('pairs each suffix with its own MIME, rejects executable content and validates bounded overrides', async () => {
    expect(uploadPolicy('avatar', 'portrait.JPG', 'image/jpeg').limit).toBe(5 * MiB)
    for (const purpose of ['document', 'receipt']) expect(uploadPolicy(purpose, 'record.pdf', 'application/pdf').limit).toBe(25 * MiB)
    expect(uploadPolicy('media', 'song.wav', 'audio/wav').limit).toBe(250 * MiB)
    expect(uploadPolicy('archive', 'bundle.zip', 'application/zip', { archive: 40 * MiB }).limit).toBe(40 * MiB)
    for (const [purpose, name, type] of [['avatar', 'a.mp4', 'video/mp4'], ['media', 'a.png', 'image/jpeg'], ['video', 'a.exe.mp4', 'video/mp4'],
      ['archive', 'a.exe', 'application/zip'], ['other', 'a.zip', 'application/zip'], ['__proto__', 'a.png', 'image/png']] as const)
      expect(() => uploadPolicy(purpose, name, type)).toThrow()
    for (const avatar of [NaN, 0, -1, 6 * MiB]) expect(() => uploadPolicy('avatar', 'x.png', 'image/png', { avatar })).toThrow()
    const body = new Blob(['MZ synthetic executable']).stream()
    await expect(streamUpload(body, video(), async () => { throw Error('accepted') })).rejects.toMatchObject({ status: 415 })
  })

  it('cancels on the first excess byte, before a producer finishes, and refuses a declared oversize before reading', async () => {
    for (const length of ['13', '1', null]) {
      let pulls = 0, cancelled = false, written = 0
      const body = new ReadableStream<Uint8Array>({
        pull(c) { c.enqueue(++pulls === 1 ? mp4 : new Uint8Array(1)) },
        cancel() { cancelled = true },
      }, { highWaterMark: 0 })
      await expect(streamUpload(body, { ...video(), limit: 12 }, async b => { written += b.length }, length)).rejects.toMatchObject({ status: 413 })
      expect([pulls, written, cancelled]).toEqual(length === '13' ? [0, 0, true] : [2, 12, true])
    }
  })

  it('publishes a split-signature 26 MiB upload through authenticated PUT, preserves it on failure and checks the session again before commit', async () => {
    const store = sqliteKeep(folder()), read = vi.spyOn(store, 'file')
    const { keep, wrap } = purposeUploads(store, { video: 27 * MiB })
    const os = await serve({ keep, first: team, seal: KEY })
    os.fetch = wrap(os.fetch)
    try {
      const bob = await came(os, 'bob')
      const put = (body: ReadableStream<Uint8Array>, browser = bob, id = 'clip') => os.fetch(new Request(AT + '/api/files/' + id + '?purpose=video&name=clip.mp4',
        { method: 'PUT', headers: { origin: AT, cookie: 'bos=' + browser.jar.get('bos'), 'content-type': 'video/mp4' }, body, duplex: 'half' } as RequestInit))
      const part = new Uint8Array(MiB)
      let n = 0
      const body = new ReadableStream<Uint8Array>({ pull(c) {
        if (n === 0) c.enqueue(mp4.slice(0, 3))
        else if (n === 1) c.enqueue(mp4.slice(3))
        else if (n < 28) c.enqueue(part)
        else c.close()
        n++
      } })
      expect((await put(body)).status).toBe(200)
      read.mockClear()
      expect((await put(new Blob(['MZ']).stream())).status).toBe(415)
      expect((await put(new Blob([mp4]).stream(), new Browser(os))).status).toBe(401)
      expect((await put(new Blob([mp4]).stream(), await came(os, 'cy'))).status).toBe(403)
      expect(read).not.toHaveBeenCalledWith('clip')
      const file = await keep.file('clip')
      expect(file?.bytes.length).toBe(26 * MiB + mp4.length)
      expect(file?.bytes.slice(0, 12)).toEqual(mp4)
      expect(file?.type).toBe('video/mp4')
      const interrupted = new ReadableStream<Uint8Array>({ async pull(c) {
        const person = os.box.one('person', 'bob')!
        await os.write('ann', [edit('person', person, { ...person, left: 99 })])
        c.enqueue(mp4); c.close()
      } }, { highWaterMark: 0 })
      expect((await put(interrupted, bob, 'later')).status).toBe(401)
      expect(await keep.file('later')).toBeNull()
      expect(await keep.beside(run => [...run('SELECT n FROM upload_parts')])).toEqual([])
    } finally { await os.close() }
  })

  it('sends a big file the way the server takes it, and holds it to the size the business set', async () => {
    const file = (name: string, type: string, size: number) => ({ name, type, size })
    expect(wayUp(file('letter.docx', 'application/msword', 24 * MiB))).toEqual({}); expect(wayUp(file('letter.docx', 'application/msword', 26 * MiB))).toEqual({ most: 25 * MiB })
    expect(wayUp(file('clip.mp4', 'video/mp4', 24 * MiB))).toEqual({}); expect(wayUp(file('clip.mp4', 'video/mp4', 51 * MiB))).toEqual({ most: 50 * MiB })
    expect(wayUp(file('a: clip.mp4', 'video/mp4', 26 * MiB))).toEqual({ as: { purpose: 'video', name: 'a- clip.mp4' } })
    expect(wayUp(file('all.zip', 'application/zip', 26 * MiB))).toEqual({ as: { purpose: 'archive', name: 'all.zip' } })
    // What the name says and what it is differ: it goes as any other file does, or not at all.
    expect(wayUp(file('clip.mp4', 'application/zip', 26 * MiB))).toEqual({ most: 25 * MiB })
    expect(wayUp(file('clip.mp4', 'video/mp4', 2 * MiB), { video: MiB })).toEqual({ most: MiB }); expect(wayUp(file('clip.mp4', 'video/mp4', 90 * MiB), { video: 100 * MiB })).toMatchObject({ as: { purpose: 'video' } })

    // The page's own way to send, up to the server, with the size read anew each time.
    let caps: UploadCaps = {}
    const store = sqliteKeep(folder()), { keep, wrap } = purposeUploads(store, () => caps), os = await serve({ keep, first: team, seal: KEY }); os.fetch = wrap(os.fetch)
    const bob = await came(os, 'bob')
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => os.fetch(new Request(AT + path, { ...init, headers: { ...(init.headers as Record<string, string>), origin: AT, cookie: 'bos=' + bob.jar.get('bos') } })))
    try {
      const clip = new File([mp4, new Uint8Array(26 * MiB)], 'clip.mp4', { type: 'video/mp4' }), source = serverSource('/api', { ask: false, who: 'bob' }), way = wayUp(clip)
      await expect(source.keepFile!('plain', clip)).rejects.toThrow(); expect(await keep.file('plain')).toBeNull()
      await source.keepFile!('clip', clip, 'as' in way ? way.as : undefined); expect((await keep.file('clip'))?.bytes.length).toBe(clip.size)
      caps = { video: MiB }; await expect(source.keepFile!('later', clip, { purpose: 'video', name: 'clip.mp4' })).rejects.toThrow(); expect(await keep.file('later')).toBeNull()
    } finally { vi.unstubAllGlobals(); await os.close() }
  })
})
