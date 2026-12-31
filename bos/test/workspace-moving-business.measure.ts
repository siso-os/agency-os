// How a big business holds up: a made-up one comes in by the importer, the real server opens it, and ten people save orders through the real API while
// others open the app, one asks for a large report and a backup is made. Not a test: it takes minutes and most of a machine.
//
//   sh bos/test/workspace-moving-business.measure.sh [thousandths of the size: 1000 is 50,000 products, 100,000 customers, 300,000 orders] [seconds a phase]
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { get as httpGet } from 'node:http'
import { cpus, totalmem } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { TooMuch } from '../workspace/src/base/bites.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { fill, type Opening } from '../workspace/src/base/opening.ts'
import { PAGED } from '../workspace/src/base/model.ts'
import { defaultRules } from '../workspace/src/calendar/sources.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { madeUp } from '../workspace/src/moving/made-up.ts'
import { moveIn } from '../workspace/src/moving/run.ts'
import { newIdOf, markOf } from '../workspace/src/moving/move.ts'
import { NONE, OWNLY } from '../workspace/src/roles/things.ts'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'

const [mode = '', ...given] = process.argv.slice(2), ms = (from: number) => Math.round((performance.now() - from) * 10) / 10
const at = (all: readonly number[], share: number) => { const some = [...all].sort((a, b) => a - b); return some.length ? Math.round(some[Math.min(some.length - 1, Math.ceil(some.length * share) - 1)]!) : 0 }
const line = (all: readonly number[]) => ({ n: all.length, p50: at(all, 0.5), p95: at(all, 0.95), max: at(all, 1) })
const began = Date.now(), say = (what: string, value: unknown) => console.log(`[${Math.round((Date.now() - began) / 1000)}s] ${what}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)

/** What a browser does when somebody opens the app: everything they may see comes over, in pages, and only then a list draws. */
async function opened(url: string, cookie: string, apart = false) {
  const from = performance.now(); let bytes = 0, asked = 0; const pages: number[] = []
  const get = async <T>(path: string, headers = {}): Promise<T> => { const began = performance.now(), answer = await fetch(`${url}/api${path}`, { headers: { cookie, ...headers } }), text = await answer.text(); pages.push(ms(began)); asked += 1; bytes += text.length; if (!answer.ok) throw new Error(`${path}: ${answer.status} ${text.slice(0, 200)}`); return JSON.parse(text) as T }
  const boot = await get<Opening>('/boot?parts=1', { 'x-opening': 'preview' }), first = ms(from), all = await get<Opening>(`/parts?key=${encodeURIComponent(boot.parts!)}`)
  // A second server does not hear what the first one wrote, so its pages may not add up to one moment. Here they only have to be as much work.
  const loose = async () => { const held = { ...all.held } as Record<string, unknown[]>; for (const kind of PAGED) { const rows: unknown[] = []; let cursor: string | null = boot.counts?.[kind] ? [boot.parts, kind, 0].join(':') : null; while (cursor) { const page: { rows: unknown[]; nextCursor: string | null } = await get(`/k/${kind}?limit=${boot.pageSize ?? 250}&cursor=${encodeURIComponent(cursor)}`); rows.push(...page.rows); cursor = page.nextCursor } held[kind] = rows } return held as typeof all.held }
  const held = apart ? await loose() : await fill({ ...boot, ...all, parts: boot.parts!, counts: boot.counts!, ...(boot.pageSize ? { pageSize: boot.pageSize } : {}) }, get)
  return { held, boot: Math.round(first), all: Math.round(ms(from)), asked, mb: Math.round(bytes / 1e5) / 10, page: line(pages) }
}
if (mode === 'open' || mode === 'report') {
  const { held, ...took } = await opened(given[0]!, given[1]!, given[2] === 'apart'), box = new Box(memorySource(), held), timed = (run: () => unknown) => { const from = performance.now(); run(); return Math.round(ms(from)) }
  const draws = { products: timed(() => thingsOf(box)), customersOwe: timed(() => owedOf(box, 'VND')), orders: timed(() => [...box.all('order')].sort((a, b) => b.at - a.at)) }
  console.log(JSON.stringify({ ...took, draws, memoryMb: Math.round(process.memoryUsage().rss / 1e6) })); process.exit(0)
}
if (mode === 'profile') {
  // Where the server's time went, per part of the run: what each function took itself, and with what it calls.
  type Node = { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }
  const from = given[0]!, windows = JSON.parse(readFileSync(join(from, 'windows.json'), 'utf8')) as [string, number, number][], files = readdirSync(from).filter((one) => one.endsWith('.cpuprofile')).sort((a, b) => statSync(join(from, b)).size - statSync(join(from, a)).size)
  const it = JSON.parse(readFileSync(join(from, files[0]!), 'utf8')) as { nodes: Node[]; samples: number[]; timeDeltas: number[]; startTime: number }, by = new Map(it.nodes.map((one) => [one.id, one])), up = new Map(it.nodes.flatMap((one) => (one.children ?? []).map((id) => [id, one.id] as const)))
  const called = (id: number) => { const { functionName, url, lineNumber } = by.get(id)!.callFrame; return `${functionName || '(nameless)'} ${url.split('/').at(-1)}:${lineNumber + 1}` }
  // Written by the server itself (`HELD`): from when to when a timer of 5 ms did not get its turn.
  type Span = [number, number]
  const noted = readdirSync(from).filter((one) => one.startsWith('held-')).map((one) => JSON.parse(readFileSync(join(from, one), 'utf8')) as { late: Span[]; commits: [number, number, number, number, number, number][]; tidied: Span[] }), held = noted.flatMap((one) => one.late), commits = noted.flatMap((one) => one.commits), tidied = noted.flatMap((one) => one.tidied)
  const copies = existsSync(join(from, 'backups.json')) ? JSON.parse(readFileSync(join(from, 'backups.json'), 'utf8')) as Span[] : []
  for (const [name, start, end] of windows) {
    const own = new Map<string, number>(), whole = new Map<string, number>(); let at = it.startTime, busy = 0
    it.samples.forEach((id, n) => { const took = it.timeDeltas[n]!; at += took; if (at < start || at > end) return; const self = called(id); own.set(self, (own.get(self) ?? 0) + took); if (!self.startsWith('(idle)')) busy += took; const met = new Set<string>(); for (let one: number | undefined = id; one; one = up.get(one)) { const each = called(one); if (!met.has(each)) { met.add(each); whole.set(each, (whole.get(each) ?? 0) + took) } } })
    // Every single piece that held the server for more than 50 ms: when, how long, and what ran. Bites that follow each other are not one: a save goes between them.
    const stops: { at: number; took: number; ran: Map<string, number> }[] = held.filter(([at, till]) => at >= start && till <= end).map(([at, till]) => ({ at, took: till - at, ran: new Map() })).sort((a, b) => a.at - b.at); let k = 0; at = it.startTime
    it.samples.forEach((id, n) => { const took = it.timeDeltas[n]!; at += took; while (k < stops.length && at > stops[k]!.at + stops[k]!.took) k += 1; const now = stops[k]; if (!now || at < now.at) return; const met = new Set<string>(); for (let one: number | undefined = id; one; one = up.get(one)) { const what = called(one); if (!met.has(what) && !what.startsWith('(root)')) { met.add(what); now.ran.set(what, (now.ran.get(what) ?? 0) + took) } } })
    const long = stops.filter((one) => one.took > 50_000).sort((a, b) => b.took - a.took)
    console.log(`== stops over 50 ms, ${name}: ${long.length}\n${long.slice(0, 12).map((one) => `${String(Math.round(one.took / 1000)).padStart(6)} ms at ${((one.at - start) / 1e6).toFixed(1)} s: ${[...one.ran].filter(([, took]) => took > one.took * 0.25).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([what, took]) => `${what} ${Math.round((100 * took) / one.took)}%`).join(' < ')}`).join('\n')}`)
    const saved = commits.filter(([at, till]) => at >= start && till <= end), times = saved.map(([at, till]) => (till - at) / 1000).sort((a, b) => a - b), part = (p: number) => (times[Math.min(times.length - 1, Math.floor(p * times.length))] ?? 0).toFixed(1), during = (spans: Span[], at: number, till: number) => (spans.some(([a, b]) => a < till && b > at) ? 'yes' : 'no')
    console.log(`== COMMIT, ${name}: ${times.length}, half ${part(0.5)} ms, 95 of 100 ${part(0.95)}, 99 of 100 ${part(0.99)}, slowest ${part(1)}\n   took ms | at s | log MB | log being tidied | backup running | machine waited for its disk ms | held back by the limit on processors ms | who tidies\n${[...saved].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, 10).map(([at, till, log, waited, back, own]) => `   ${((till - at) / 1000).toFixed(1)} | ${((at - start) / 1e6).toFixed(1)} | ${till - at > 20_000 ? (log / 1e6).toFixed(1) : '-'} | ${during(tidied, at, till)} | ${during(copies, at, till)} | ${(waited / 1000).toFixed(1)} | ${(back / 1000).toFixed(1)} | ${own ? 'SQLite' : 'thread'}`).join('\n')}`)
    const top = (all: Map<string, number>, many: number) => [...all].sort((a, b) => b[1] - a[1]).slice(0, many).map(([one, took]) => `${String(Math.round(took / 1000)).padStart(7)} ms ${String(Math.round((100 * took) / busy)).padStart(3)}%  ${one}`).join('\n')
    console.log(`== ${name}: ${Math.round((end - start) / 1000)} ms, busy ${Math.round(busy / 1000)}\n itself\n${top(own, 12)}\n with what it calls\n${top(whole, Number(given[1] ?? 45))}`)
  }
  process.exit(0)
}
if (mode === 'probe') {
  // One small question after another that needs nothing from the store. The longest answer is how long the server was away.
  const slow: { at: number; ms: number }[] = [], all: number[] = []; let ends = false; process.on('message', () => { ends = true })
  while (!ends) { const from = performance.now(), when = Date.now(); try { await (await fetch(`${given[0]}/api/alive`)).text() } catch { slow.push({ at: when, ms: -1 }) } const took = ms(from); all.push(took); if (took > 500) slow.push({ at: when, ms: Math.round(took) }); await wait(20) }
  process.send!({ ...line(all), over500: slow.length, worst: slow.sort((a, b) => b.ms - a.ms).slice(0, 8) }, () => process.exit(0))
  await new Promise(() => {})
}

const app = given[0]!, folder = given[1]!, scale = Number(given[2] ?? 1000) / 1000, span = Number(given[3] ?? 60) * 1000, data = join(folder, 'data'), me = process.argv[1]!, file = join(folder, 'business.ndjson'), db = join(data, 'business.db')
const skip = (process.env.SKIP ?? '').split(',')
mkdirSync(data, { recursive: true })
const env = { ...process.env, DATA: data, PORT: '0', HOST: '127.0.0.1', NODE_NO_WARNINGS: '1' }, kids = new Set<ChildProcess>(); process.on('exit', () => { for (const one of kids) one.kill('SIGKILL') }); for (const cut of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(cut, () => process.exit(1))
/** Loaded into the server that is measured. A timer of 5 ms notes each time it came more than 50 ms late: that is what a save would have waited. And every
 *  COMMIT: when, how long, how large the log was, whether the log was being tidied, how long the whole machine waited for its disk meanwhile, and how long our
 *  own limit on processors held us back. SIGUSR2 changes who tidies the log: our thread, or SQLite inside a save (it sees no large log then, so the thread rests). */
const HELD = `data:text/javascript,${encodeURIComponent(`import fs, { readFileSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { Worker, isMainThread } from 'node:worker_threads'
if (isMainThread) {
  const now = () => Number(process.hrtime.bigint() / 1000n), late = [], commits = [], tidied = []; let last = now()
  setInterval(() => { const at = now(); if (at - last > 50000) late.push([last, at]); last = at }, 5).unref()
  const size = fs.statSync, bases = new Set(); let own = false
  fs.statSync = (path, ...more) => (own && String(path).endsWith('business.db-wal') ? { size: 0 } : size(path, ...more)); syncBuiltinESMExports()
  process.on('SIGUSR2', () => { own = !own; for (const base of bases) try { base.exec('PRAGMA wal_autocheckpoint = ' + (own ? 1000 : 64000)) } catch { bases.delete(base) } })
  let limits = ''; try { limits = '/sys/fs/cgroup' + readFileSync('/proc/self/cgroup', 'utf8').trim().split('::')[1] + '/cpu.stat' } catch {}
  const heldBack = () => { try { return Number(/^throttled_usec (\\d+)/m.exec(readFileSync(limits, 'utf8'))[1]) } catch { return 0 } }
  const disk = () => { try { return Number(/^some.*total=(\\d+)/m.exec(readFileSync('/proc/pressure/io', 'utf8'))[1]) } catch { return 0 } }, log = () => { try { return size(process.env.DATA + '/business.db-wal').size } catch { return 0 } }
  const exec = DatabaseSync.prototype.exec
  DatabaseSync.prototype.exec = function (sql) { if (sql !== 'COMMIT') return exec.call(this, sql); bases.add(this); const waited = disk(), back = heldBack(), from = now(); try { return exec.call(this, sql) } finally { const till = now(); commits.push([from, till, till - from > 20000 ? log() : 0, disk() - waited, heldBack() - back, own ? 1 : 0]) } }
  const post = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (...given) { if (given[0] === 0) { const one = [now(), Infinity]; tidied.push(one); this.once('message', () => { one[1] = now() }) } return post.apply(this, given) }
  process.on('exit', () => writeFileSync(${JSON.stringify(process.env.PROF ?? '')} + '/held-' + process.pid + '.json', JSON.stringify({ late, commits, tidied: tidied.map(([from, till]) => [from, Math.min(till, now())]) })))
}`)}`
const start = async () => { const from = performance.now(), it = spawn(process.execPath, [...(process.env.HEAP ? [`--max-old-space-size=${process.env.HEAP}`] : []), ...(process.env.HEAPPROF ? ['--heap-prof', `--heap-prof-dir=${process.env.HEAPPROF}`] : []), ...(process.env.PROF ? ['--cpu-prof', `--cpu-prof-dir=${process.env.PROF}`, '--import', HELD] : []), 'dist-server/start.js'], { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'] }); kids.add(it); let said = '', wrong = ''; it.stderr.on('data', (some) => { wrong += some }); const url = await new Promise<string>((done, fail) => { it.stdout.on('data', (some) => { said += some; const found = /http:\/\/127\.0\.0\.1:\d+/.exec(said); if (found) done(found[0]) }); it.on('exit', (code, signal) => { say('server stopped unexpectedly', { code, signal, outOfMemory: /heap out of memory/i.test(wrong) }); fail(new Error(`The server stopped: ${code} ${wrong.slice(-2000)}`)) }) }); return { it, url, ms: Math.round(ms(from)), wrong: () => wrong } }
const stop = (it: ChildProcess) => new Promise<void>((done) => { if (it.exitCode !== null || it.signalCode) { say('A SERVER HAD STOPPED BY ITSELF', { code: it.exitCode, signal: it.signalCode }); kids.delete(it); return done() } it.removeAllListeners('exit'); it.on('exit', () => { kids.delete(it); done() }); it.kill('SIGTERM') })
const memory = (it: ChildProcess) => { try { const text = readFileSync(`/proc/${it.pid}/status`, 'utf8'), of = (what: string) => Math.round(Number(new RegExp(`${what}:\\s+(\\d+)`).exec(text)?.[1] ?? 0) / 1000); return { now: of('VmRSS'), peak: of('VmHWM') } } catch { return { now: 0, peak: 0 } } }
const mb = (path: string) => { try { return Math.round(statSync(path).size / 1e5) / 10 } catch { return 0 } }

function indexed(): { ready: boolean; found: number } { const base = new DatabaseSync(db, { readOnly: true }); try { return { ready: (base.prepare("SELECT value FROM items_index_state WHERE key = 'fts_ready'").get() as { value: string } | undefined)?.value === '1', found: Number((base.prepare('SELECT COUNT(*) AS n FROM items_fts_map').get() as { n: number }).n) } } catch { return { ready: false, found: -1 } } finally { base.close() } }
let from = performance.now()
/** With PROF=<folder> the server writes down where its time went; `windows.json` there says which part of the run was which (`node … profile <folder>`). */
const windows: [string, number, number][] = [], stamp = () => Number(process.hrtime.bigint() / 1000n), windowed = (name: string, from: number) => { if (!process.env.PROF) return; windows.push([name, from, stamp()]); writeFileSync(join(process.env.PROF, 'windows.json'), JSON.stringify(windows)) }
/** One processor alone, on work like the server's own: so two machines can be told apart. */
const strength = () => { const one = { id: 'x', lines: Array.from({ length: 4 }, (_, n) => ({ id: `${n}`, words: 'Made-up line', count: n, price: 1000 * n })) }; const runs = [0, 1, 2].map(() => { const from = performance.now(); for (let n = 0; n < 300_000; n += 1) JSON.parse(JSON.stringify(one)); const hash = createHash('sha256'); for (let n = 0; n < 200; n += 1) hash.update(Buffer.alloc(1 << 20)); hash.digest(); return ms(from) }); return Math.round(Math.min(...runs)) }
say('machine', { oneCoreMs: strength(), cores: cpus().length, model: cpus()[0]?.model, memoryGb: Math.round(totalmem() / 1e9), node: process.version, disk: execFileSync('df', ['-PT', folder]).toString().split('\n')[1]?.split(/\s+/).slice(0, 2).join(' ') })
const size = { products: Math.round(50_000 * scale), customers: Math.round(100_000 * scale), orders: Math.round(300_000 * scale), staff: 40 }
const kept = process.env.KEPT ?? '', whole = join(kept, `business-${scale}.db`)
if (kept && existsSync(whole)) { const once = await start(); await stop(once.it); for (const more of ['-wal', '-shm']) if (existsSync(db + more)) renameSync(db + more, `${db}.old${more}`); renameSync(whole, db); for (const more of ['.old-wal', '.old-shm']) rmSync(db + more, { force: true }); say('business.db', { from: 'prepared before', mb: mb(db) }) } else {
madeUp(file, size)
say('size', size); say('file made', { mb: mb(file), seconds: Math.round(ms(from) / 1000) })
const once = await start(); await stop(once.it)
from = performance.now(); const looked = await moveIn(data, file, { dry: true }); say('dry run', { seconds: Math.round(ms(from) / 100) / 10, stops: looked.stops, peakMb: Math.round(process.resourceUsage().maxRSS / 1000) })
from = performance.now(); const came = await moveIn(data, file); rmSync(file); say('import', { seconds: Math.round(ms(from) / 100) / 10, stops: came.stops, peakMb: Math.round(process.resourceUsage().maxRSS / 1000), here: came.here, owed: came.owed }); say('business.db', { mb: mb(db) })
if (!skip.includes('history')) { const keep = sqliteKeep(data); from = performance.now(); say('history checked', { ...(await keep.checkLog()), seconds: Math.round(ms(from) / 1000) }); await keep.close() }
// Until its search is built, a big business is not in its everyday state: the server does that by itself when nobody asks it anything.
const quiet = await start(); from = performance.now(); let slept = indexed(); while (!slept.ready && ms(from) < 900_000) { await wait(3000); slept = indexed() } say('search built with nobody there', { ...slept, seconds: Math.round(ms(from) / 1000), memoryMb: memory(quiet.it) }); await stop(quiet.it); say('business.db with its search', { mb: mb(db), walMb: mb(`${db}-wal`) })
}
// Moved, not copied: the test machine has no room for two. The next run goes on with it, orders saved here and all.
const keepIt = () => { if (!kept) return; const base = new DatabaseSync(db); base.exec('PRAGMA wal_checkpoint(TRUNCATE)'); base.close(); mkdirSync(kept, { recursive: true }); renameSync(db, whole); say('kept', { mb: mb(whole) }) }
if (process.env.STAGE === 'prepare') { keepIt(); process.exit(0) }

const mark = markOf('made-up/shop'), staff = Array.from({ length: 40 }, (_, n) => n + 1).filter((n) => n % 5 < 2 && n % 19).slice(0, 10).map((n) => newIdOf(mark, 'staff', `s${n}`))
// The first start of a file from before makes its new indexes, and nobody can come in until then.
if (process.env.TWICE) { const one = await start(); say('first start of this file', { ms: one.ms, memoryMb: memory(one.it) }); await stop(one.it) }
const { it, url, ms: ready, wrong } = await start(); say('server ready', { ms: ready, memoryMb: memory(it) })
// The last one is the owner, who sees everything: the report is theirs.
const linkTook: number[] = []
const comeIn = async (at: string, who = [...staff, '']) => { const all: { id: string; cookie: string }[] = []; for (const id of who) { const from = performance.now(), link = execFileSync(process.execPath, ['dist-server/start.js', 'link', ...(id ? [id] : [])], { cwd: app, env, encoding: 'utf8' }).trim().split('/').at(-1)!; linkTook.push(ms(from)); const answer = await fetch(`${at}/api/door`, { method: 'POST', headers: { origin: at, connection: 'close', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }); if (!answer.ok) throw new Error(`${id} cannot come in: ${answer.status} ${await answer.text()}`); all.push({ id, cookie: answer.headers.getSetCookie().map((one) => one.split(';')[0]).join('; ') }) } return all }
const people = await comeIn(url); let readers = people
say('ten people signed in', { link: line(linkTook) })

let reads = url
const saved = new Set<string>(), unsure = new Set<string>(), refused: string[] = []; let turn = 0
async function phase(name: string, long: () => boolean, beside: () => Promise<unknown>) {
  const opened = stamp()
  const took: Record<string, number[]> = { save: [], pay: [], orders: [], rows: [], find: [], openOwner: [], openManager: [], openSeller: [], ordersSeller: [], paymentsSeller: [] }, bad: Record<string, number> = {}, probe = spawn(process.execPath, ['--no-warnings', me, 'probe', url], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); kids.add(probe)
  let ends = false; const began = performance.now(), before = saved.size, wrongs = refused.length
  const read = async (what: string, path: string, cookie: string) => { const from = performance.now(), wrong = (said: string) => { const key = `${what} ${said}`; bad[key] = (bad[key] ?? 0) + 1 }; try { const answer = await fetch(`${reads}/api${path}`, { headers: { cookie } }); await answer.text(); if (!answer.ok) wrong(String(answer.status)) } catch (error) { wrong(String((error as { cause?: { code?: string } }).cause?.code ?? error)) } took[what]!.push(ms(from)) }
  const work = people.slice(0, 10).map(async ({ id, cookie }, k) => {
    await wait(k * 97)
    // The browser holds this line open all day: what the others save comes over it.
    const ear = new AbortController(); const heard = Number((await (await fetch(`${reads}/api/k/person?limit=1`, { headers: { cookie: readers[k]!.cookie } })).json() as { at?: number }).at ?? 0); void fetch(`${url}/api/follow?paged=1&tab=load${k}&from=${heard}`, { headers: { cookie }, signal: ear.signal }).then(async (answer) => { for await (const _ of answer.body!) { /* heard */ } }).catch(() => {})
    while (!ends) {
      const n = (turn += 1), pick = (many: number) => 1 + ((n * 7919) % many), row = newIdOf(mark, 'customer', `c${String(pick(size.customers)).padStart(7, '0')}`)
      await read('orders', '/k/order?limit=100', readers[k]!.cookie); await wait(100 + (n % 7) * 30)
      await read('find', `/find?q=${n % 3 === 0 ? `DH${String(pick(size.orders)).padStart(7, '0')}` : n % 3 === 1 ? `0000${String(pick(size.customers)).padStart(7, '0')}` : `MU-${pick(size.products)}`}`, readers[k]!.cookie); await wait(100)
      const now = Date.now(), order = `load-${process.pid}-${n}`, price = (40_000 + (n % 900)) * 1000, stock = newIdOf(mark, 'product', `p${String(pick(size.products)).padStart(7, '0')}`)
      const change = { id: `c-${order}`, of: 'order', item: order, at: now, by: id, was: null, now: { id: order, number: `T${process.pid}-${n}`, who: 'Made-up buyer', row, lines: [{ id: `${order}-1`, words: 'Made-up line', count: 1 + (n % 3), price, tax: '10', stock }], taxIn: true, currency: 'VND', state: 'confirmed', steps: [{ id: `${order}-s`, to: 'confirmed', by: id, at: now }], by: id, at: now } }
      const from = performance.now()
      try { const answer = await fetch(`${url}/api/changes`, { method: 'POST', headers: { cookie, origin: url, 'content-type': 'application/json' }, body: JSON.stringify({ changes: [change] }), signal: AbortSignal.timeout(120_000) }), text = await answer.text(); took.save!.push(ms(from)); if (answer.status === 200) saved.add(order); else refused.push(`${answer.status} ${text.slice(0, 160)}`) } catch (error) { took.save!.push(ms(from)); unsure.add(order); refused.push(`no answer: ${String(error).slice(0, 120)}`) }
      // Every third one is paid at once, and that is a save too.
      if (n % 3 === 0 && saved.has(order)) { const from = performance.now(), paid = `${order}-paid`, change = { id: `c-${paid}`, of: 'payment', item: paid, at: Date.now(), by: id, was: null, now: { id: paid, dir: 'in', way: 'cash', for: 'part', amount: price, currency: 'VND', order, by: id, at: Date.now() } }
        try { const answer = await fetch(`${url}/api/changes`, { method: 'POST', headers: { cookie, origin: url, 'content-type': 'application/json' }, body: JSON.stringify({ changes: [change] }), signal: AbortSignal.timeout(60_000) }); if (!answer.ok) { const key = `pay ${answer.status} ${(await answer.text()).slice(0, 80)}`; bad[key] = (bad[key] ?? 0) + 1 } } catch (error) { bad[`pay ${String(error).slice(0, 60)}`] = 1 }
        took.pay!.push(ms(from)) }
      await wait(100); await read('rows', `/k/row?limit=100`, readers[k]!.cookie); await wait(300 + (n % 5) * 100)
    }
    ear.abort()
  })
  // And somebody opens the app every other second: the owner, a manager, a seller, in turn. A seller looks at their orders and what came in for them.
  work.push((async () => { for (let n = 0; !ends; n += 1) { const [what, k] = ([['openOwner', 10], ['openManager', 1], ['openSeller', 0]] as const)[n % 3]!, cookie = readers[k]!.cookie; await read(what, '/boot?parts=1', cookie); if (k === 0) { await read('ordersSeller', '/k/order?limit=100', cookie); await read('paymentsSeller', '/k/payment?limit=100', cookie) } await wait(2000) } })())
  const [extra] = await Promise.all([beside(), (async () => { while (performance.now() - began < span || long()) await wait(200); ends = true })()]); await Promise.all(work)
  const silent = await new Promise((done) => { probe.once('message', done); probe.send('end') }); kids.delete(probe)
  windowed(name, opened)
  say(name, { seconds: Math.round(ms(began) / 1000), ...Object.fromEntries(Object.entries(took).map(([what, all]) => [what, line(all)])), saved: saved.size - before, refused: refused.length - wrongs, why: refused.slice(wrongs, wrongs + 1), bad, alive: silent, memoryMb: memory(it), dbMb: mb(db), walMb: mb(`${db}-wal`), ...(extra ? { beside: extra } : {}) })
}
const child = (what: string, args: string[], cwd = app) => new Promise<{ seconds: number; code: number | null; said: string }>((done) => { const from = performance.now(), one = spawn(process.execPath, args, { cwd, env, timeout: 600_000, stdio: ['ignore', 'pipe', 'pipe'] }); kids.add(one); let said = ''; one.stdout.on('data', (some) => { said += some }); one.stderr.on('data', (some) => { said += some }); one.on('exit', (code) => { kids.delete(one); done({ seconds: Math.round(ms(from) / 100) / 10, code, said: said.trim().slice(-900) }) }) })
const opens = (what: string, k: number) => child(what, ['--no-warnings', '--max-old-space-size=6000', me, what, reads, readers[k]!.cookie, ...(reads === url ? [] : ['apart'])])
/** One answer as a browser asks for it, packed, with how many bytes went over. */
const raw = (path: string, cookie: string) => new Promise<{ text: string; over: number }>((done, fail) => { httpGet(path, { headers: { cookie, 'accept-encoding': 'gzip' } }, (answer) => { const all: Buffer[] = []; answer.on('data', (some: Buffer) => all.push(some)); answer.on('error', fail); answer.on('end', () => { const body = Buffer.concat(all); if (answer.statusCode !== 200) return fail(new Error(`${path}: ${answer.statusCode}`)); done({ text: (answer.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body).toString('utf8'), over: body.length }) }) }).on('error', fail) })
// One at a time first: what each question costs when nobody else is there.
const alone = async (who: string, { cookie }: { cookie: string }) => {
  const opened = stamp(), said: Record<string, unknown> = {}, ask = async (what: string, path: string, headers = {}) => { const all: number[] = []; let bytes = 0; for (let n = 0; n < 6; n += 1) { const from = performance.now(), text = await (await fetch(`${url}/api${path}`, { headers: { cookie, ...headers } })).text(); all.push(ms(from)); bytes = text.length } said[what] = { each: all.map(Math.round), p50: at(all, 0.5), max: at(all, 1), kb: Math.round(bytes / 100) / 10 } }
  // The page can be used with the first answer. What it says of the money may come later, and that is what people notice next.
  const opening = performance.now(), first = await (await fetch(`${url}/api/boot?parts=1`, { headers: { cookie, 'x-opening': 'preview' } })).json() as Opening, usable = Math.round(ms(opening)); let soon = !!first.soon, asked = 0
  while (soon && asked < 40) { asked += 1; soon = !!(await (await fetch(`${url}/api/figures`, { headers: { cookie, 'x-opening': 'preview' } })).json() as { soon?: string }).soon }
  said['the first opening'] = { usable, figures: soon ? 'never' : Math.round(ms(opening)), asked }
  await ask('opening, first answer', '/boot?parts=1', { 'x-opening': 'preview' }); for (const kind of ['order', 'row', 'bill', 'payment']) await ask(`first 100 of ${kind}`, `/k/${kind}?limit=100`);
  // A screen never shows part of a list: the browser fetches all of a kind, 2,000 at a time, before it draws the first row. So this is the wait for the first
  // rows of each. `onAPhone` is worked out and not waited for: the same pages, as many bytes as really went over, at 10 megabits a second and 100 ms there and back.
  for (const [screen, kind] of [['orders', 'order'], ['payments', 'payment'], ['bills', 'bill'], ['products', 'row']] as const) {
    const from = performance.now(), boot = await (await fetch(`${url}/api/boot?parts=1`, { headers: { cookie } })).json() as Opening; let cursor: string | null = boot.counts?.[kind] ? `${boot.parts}:${kind}:0` : null, bytes = 0, sent = 0, many = 0, pages = 0, slowest = 0
    while (cursor) { const one = performance.now(), { text, over } = await raw(`${url}/api/k/${kind}?limit=2000&cursor=${encodeURIComponent(cursor)}`, cookie), page = JSON.parse(text) as { rows: unknown[]; nextCursor: string | null }; slowest = Math.max(slowest, ms(one)); bytes += text.length; sent += over; many += page.rows.length; pages += 1; cursor = page.nextCursor }
    const seconds = Math.round(ms(from) / 100) / 10; said[`first rows of the ${screen} screen`] = { seconds, onAPhone: Math.round(10 * (seconds + sent * 8 / 10e6 + pages * 0.1)) / 10, rows: many, pages, slowestPage: slowest, mb: Math.round(bytes / 1e5) / 10, mbSent: Math.round(sent / 1e5) / 10 } }
  await ask('find an order by number', '/find?q=DH0000123'); await ask('find a customer by phone', '/find?q=00000000123'); await ask('find a product by code', '/find?q=MU-123'); windowed(`alone, ${who}`, opened); say(`alone, ${who}`, said)
}
if (!skip.includes('alone')) {
await alone('the owner', people[10]!); await alone('a manager', people.find((one) => /-s\d*[05]$/.test(one.id)) ?? people[1]!); await alone('a seller', people.find((one) => /-s\d*[16]$/.test(one.id)) ?? people[0]!)
// Every save of money makes the first look at the app work something out again. Who opens it right after one?
{ const said: Record<string, number[]> = { owner: [], manager: [], seller: [] }
  for (let n = 0; n < 9; n += 1) {
    const [who, k] = ([['owner', 10], ['manager', 1], ['seller', 0]] as const)[n % 3]!, now = Date.now(), id = `load-first-${process.pid}-${n}`, by = people[1]!
    const change = { id: `c-${id}`, of: 'order', item: id, at: now, by: by.id, was: null, now: { id, number: `F${process.pid}-${n}`, who: 'Made-up buyer', lines: [{ id: `${id}-1`, words: 'Made-up line', count: 1, price: 50_000_000, tax: '10' }], taxIn: true, currency: 'VND', state: 'confirmed', steps: [{ id: `${id}-s`, to: 'confirmed', by: by.id, at: now }], by: by.id, at: now } }
    const answer = await fetch(`${url}/api/changes`, { method: 'POST', headers: { cookie: by.cookie, origin: url, 'content-type': 'application/json' }, body: JSON.stringify({ changes: [change] }) }); if (!answer.ok) throw new Error(await answer.text()); saved.add(id)
    const from = performance.now(); await (await fetch(`${url}/api/boot?parts=1`, { headers: { cookie: people[k]!.cookie } })).text(); said[who]!.push(ms(from)) }
  say('alone, opening right after a save', said) }
}
const copies: [number, number][] = []; let busy = false; const till = async <T,>(work: Promise<T>) => { busy = true; try { return await work } finally { busy = false } }
const report = () => opens('report', 10), backup = async (name: string) => { const began = stamp(), done = await child('backup', ['dist-server/start.js', 'backup', join(folder, name)]), size = mb(join(folder, name)); if (process.env.PROF) { copies.push([began, stamp()]); writeFileSync(join(process.env.PROF, 'backups.json'), JSON.stringify(copies)) } rmSync(join(folder, name), { recursive: true, force: true }); return { ...done, mb: size } }
const only = (process.env.PHASES ?? 'ABCDEFGHIJ').split('')
if (only.includes('A')) await phase('A nothing else', () => false, async () => undefined)
if (only.includes('B')) await phase('B one large report', () => busy, () => till(report()))
if (only.includes('C')) await phase('C one backup', () => busy, () => till(backup('c.db')))
if (only.includes('D')) await phase('D one large report and one backup', () => busy, () => till(Promise.all([report(), backup('d.db')])))
// The same file and the same people, and every 9 s another one tidies the log (`HELD`).
if (only.includes('W') && process.env.PROF) await phase('W the log tidied by the thread and by SQLite, in turns', () => false, async () => { for (let n = 0; n < 2 * Math.floor(span / 18_000); n += 1) { await wait(9_000); it.kill('SIGUSR2') } })
if (only.includes('V')) {
  // Somebody is erased while a backup reads the file: how long the owner waits for the answer, and everybody else for theirs.
  const page = await (await fetch(`${url}/api/k/row?limit=250`, { headers: { cookie: people[10]!.cookie } })).json() as { rows: { id: string; values?: Record<string, unknown> }[] }, one = page.rows.find(({ values }) => Object.values(values ?? {}).some((each) => /^\+?\d{9,}$/.test(String(each))))
  if (!one) say('V nobody to erase on the first page', page.rows.length)
  else await phase('V somebody is erased while a backup runs', () => busy, () => till(Promise.all([backup('v.db'), (async () => {
    await wait(2_000); const headers = { cookie: people[10]!.cookie, origin: url, 'content-type': 'application/json' }, from = performance.now(), goes = await (await fetch(`${url}/api/forget?of=row&id=${encodeURIComponent(one.id)}`, { headers })).json() as { papers?: unknown[]; more?: number; is?: string }, asked = ms(from), second = performance.now()
    const answer = await fetch(`${url}/api/forget`, { method: 'POST', headers, body: JSON.stringify({ of: 'row', id: one.id, papers: (goes.papers?.length ?? 0) + (goes.more ?? 0), is: goes.is }) }), said = await answer.json() as { later?: boolean; lines?: number }
    return { whatGoesMs: asked, erasedMs: ms(second), status: answer.status, fileLater: said.later ?? false, lines: said.lines }
  })()])))
}
if (only.includes('E') || only.includes('F')) {
  // As if whatever only reads had a connection and a thread of its own: a second server on the same file answers it, and the first one only saves.
  const second = await start(); reads = second.url; readers = await comeIn(reads); say('a second one for reading', { ms: second.ms, memoryMb: memory(second.it) })
  if (only.includes('E')) await phase('E reads apart: nothing else', () => false, async () => undefined)
  if (only.includes('F')) await phase('F reads apart: one large report and one backup', () => busy, () => till(Promise.all([report(), backup('f.db')])))
  say('the second one', memory(second.it)); await stop(second.it)
}

// ---- many at once, on the one server
const owner = people[10]!, asks = (cookie: string, path: string, how: RequestInit = {}) => fetch(`${url}/api${path}`, { ...how, headers: { cookie, origin: url, 'content-type': 'application/json', ...(how.headers as object) } })
const nowAt = async (cookie: string) => Number((await (await asks(cookie, '/k/person?limit=1')).json() as { at: number }).at)
const put = async (cookie: string, changes: object[]) => { const answer = await asks(cookie, '/changes', { method: 'POST', body: JSON.stringify({ changes }) }); if (!answer.ok) throw new Error(`${answer.status} ${(await answer.text()).slice(0, 200)}`) }
const plainOrder = (id: string, by: string) => ({ id: `c-${id}`, of: 'order', item: id, at: Date.now(), by, was: null, now: { id, number: id, who: 'Made-up buyer', lines: [{ id: `${id}-1`, words: 'Made-up line', count: 1, price: 50_000_000, tax: '10' }], taxIn: true, currency: 'VND', state: 'draft', steps: [], by, at: Date.now() } })
const first = (await (await asks(owner.cookie, '/k/person?limit=250')).json() as { rows: Record<string, unknown>[] }).rows.find((one) => one.access === 'owner')!, boss = String(first.id)
/** What a page does when it is told `reset`: the opening in pages, with the orders it had on the screen. */
const reopen = async (cookie: string) => { const boot = await (await asks(cookie, '/boot?parts=1')).json() as Opening, rest = await asks(cookie, `/parts?key=${encodeURIComponent(boot.parts!)}`); if (!rest.ok) throw new Error(`parts ${rest.status}`); await rest.text(); const rows: { id: string; by: string; whose?: string }[] = []; let cursor: string | null = boot.counts?.order ? `${boot.parts}:order:0` : null; while (cursor) { const answer = await asks(cookie, `/k/order?limit=2000&cursor=${encodeURIComponent(cursor)}`); if (!answer.ok) throw new Error(`orders ${answer.status}`); const page = await answer.json() as { rows: typeof rows; nextCursor: string | null }; rows.push(...page.rows); cursor = page.nextCursor } return { at: boot.at, rows } }
/** Follows like a page and says what the first word of all of it was. */
const follows = (cookie: string, tab: string, from: number, on: () => void) => { const ear = new AbortController(); let ready!: () => void; const there = new Promise<void>((done) => { ready = done }), word = (async () => { const answer = await fetch(`${url}/api/follow?paged=1&tab=${tab}&from=${from}`, { headers: { cookie }, signal: ear.signal }); if (!answer.ok) return `${answer.status}`; let text = ''; for await (const some of answer.body!.pipeThrough(new TextDecoderStream())) { text += some; ready(); if (/^event: reset$/m.test(text)) { on(); return 'reset' } if (/^event: all$/m.test(text)) return 'all' } return 'ended' })().catch((error) => String(error)).finally(() => { ready() }); return { word, there, stop: () => ear.abort() } }
const reset = async (who: typeof people, from: (cookie: string) => Promise<number>, then: () => Promise<unknown>, right: (id: string, rows: { by: string; whose?: string }[]) => number) => {
  let told = 0; const lines = await Promise.all(who.map(async ({ cookie }, n) => follows(cookie, `crowd${n}`, await from(cookie), () => { told ||= performance.now() }))); await Promise.all(lines.map((one) => one.there)); const began = performance.now(); await then()
  const words: Record<string, number> = {}, took: number[] = [], again: Record<string, number> = {}; let wrong = 0
  await Promise.all(lines.map(async (line, n) => { const word = await Promise.race([line.word, wait(15_000).then(() => 'nothing')]); words[word] = (words[word] ?? 0) + 1; line.stop(); if (word !== 'reset') return; for (;;) try { const { rows } = await reopen(who[n]!.cookie); wrong += right(who[n]!.id, rows); break } catch (error) { const key = String(error).slice(0, 60); again[key] = (again[key] ?? 0) + 1; if (Object.values(again).reduce((a, b) => a + b, 0) > 500) break; await wait(500 + Math.random() * 500) } took.push(ms(began)) }))
  return { words, backAfter: line(took), openedAgain: again, ordersTheyMayNotSee: wrong, memoryMb: memory(it) } }
if (only.includes('G')) {
  const back = people.slice(0, 10), old = new Map(await Promise.all(back.map(async ({ cookie }) => [cookie, await nowAt(cookie)] as const)))
  for (let part = 0; part < 60; part += 1) await put(owner.cookie, Array.from({ length: 100 }, (_, n) => plainOrder(`bulk-${process.pid}-${part}-${n}`, boss)))
  await phase('G ten come back at once after 6,000 changes', () => busy, () => till(reset(back, async (cookie) => old.get(cookie)!, async () => undefined, () => 0)))
}
if (only.includes('H')) {
  // All five kinds of staff follow; sellers lose the sight of what is not theirs, and get it back.
  const thirty = await comeIn(url, Array.from({ length: 40 }, (_, n) => n + 1).filter((n) => n % 19).slice(0, 30).map((n) => newIdOf(mark, 'staff', `s${n}`)))
  const id = newIdOf(mark, 'role', 'r2'), role = async () => ((await (await asks(owner.cookie, '/k/role?limit=250')).json()) as { rows: { id: string; parts?: Record<string, { sees?: string }> }[] }).rows.find((one) => one.id === id)!
  const sellers = new Set(Array.from({ length: 40 }, (_, n) => n + 1).filter((n) => n % 5 === 1).map((n) => newIdOf(mark, 'staff', `s${n}`))), was = await role(), narrow = { ...was, parts: { ...was.parts, orders: { ...was.parts?.orders, sees: 'own' }, customers: { ...was.parts?.customers, sees: 'own' } } }
  const wide = { ...was, parts: { ...was.parts, orders: { ...was.parts?.orders, sees: 'all' }, customers: { ...was.parts?.customers, sees: 'all' } } }
  const turn = async (from: object, to: object) => { await put(owner.cookie, [{ id: `c-role-${process.pid}-${Math.random()}`, of: 'role', item: id, at: Date.now(), by: boss, was: from, now: to }]) }
  await turn(was, wide)
  await phase('H a role loses its sight while thirty follow', () => busy, () => till(reset(thirty.filter((one) => sellers.has(one.id)).concat(thirty.filter((one) => !sellers.has(one.id))), nowAt, () => turn(wide, narrow), (who, rows) => (sellers.has(who) ? rows.filter((one) => /^bulk-/.test((one as { id?: string }).id ?? '') || (one.by === boss && one.whose !== who)).length : 0)).then(async (one) => { await turn(narrow, was); return one })))
}
for (const which of ['L', 'M'] as const) if (only.includes(which)) {
  // Ten sellers' pages are open. One customer goes to another seller, and then the sellers' role changes: each time all ten may see other things. L is
  // like the page of today, M like a page from before (it takes everything in one go, as long as the business is small). SPREAD: they come back within so many ms.
  const table = ((await (await asks(owner.cookie, '/k/table?limit=250')).json()) as { rows: { id: string; name: string; fields: { id: string; name: string; type: string }[] }[] }).rows.find((one) => one.name === 'Khách hàng')!, spread = Number(process.env.SPREAD ?? 0), old = which === 'M'
  const role = ((await (await asks(owner.cookie, '/k/role?limit=250')).json()) as { rows: { id: string; parts?: Record<string, { sees?: string }>; tables?: object }[] }).rows.find((one) => one.id === newIdOf(mark, 'role', 'r2'))!
  const change = (of: string, item: string, was: object | null, now: object) => ({ id: `c-${which}-${process.pid}-${Math.random()}`, of, item, at: Date.now(), by: boss, was, now })
  const more = [1, 2].map((n) => `load-seller-${which}-${process.pid}-${n}`), ids = [...Array.from({ length: 40 }, (_, n) => n + 1).filter((n) => n % 5 === 1).map((n) => newIdOf(mark, 'staff', `s${n}`)), ...more]
  await put(owner.cookie, more.map((id, n) => change('person', id, null, { id, name: `Made-up seller ${n}`, role: '', team: '', email: `${id}@shop.example`, access: 'member', roles: [role.id] })))
  if (!table.fields.some((one) => one.id === 'load-whose')) await put(owner.cookie, [change('table', table.id, { fields: table.fields }, { fields: [...table.fields, { id: 'load-whose', name: 'Made-up seller of', type: 'person' }] })])
  const customers = Array.from({ length: Math.min(1000, size.customers) }, (_, n) => ({ id: newIdOf(mark, 'customer', `c${String(n + 1).padStart(7, '0')}`), values: {} as Record<string, unknown> })), sets = (one: (typeof customers)[number], who: string) => change('row', one.id, { values: { 'load-whose': one.values['load-whose'] ?? null } }, { values: { 'load-whose': who } })
  for (let n = 0; n < customers.length; n += 100) await put(owner.cookie, customers.slice(n, n + 100).map((one, k) => { const made = sets(one, ids[(n + k) % ids.length]!); one.values['load-whose'] = ids[(n + k) % ids.length]!; return made }))
  // The role sees its own customers and orders, in this list too, whatever it was made with.
  const own = { ...role, parts: { ...role.parts, orders: { ...role.parts?.orders, sees: 'own' }, customers: { ...role.parts?.customers, sees: 'own' } }, tables: { ...role.tables, [table.id]: OWNLY } }, less = { ...own, parts: { ...own.parts, customers: NONE } }
  await put(owner.cookie, [change('role', role.id, role, own)])
  const ten = await comeIn(url, ids), count = async (cookie: string) => ((await (await asks(cookie, '/boot?parts=1')).json()) as Opening).counts
  say(`${which} ready`, { sellers: ten.length, customersGiven: customers.length, oneSellerSees: await count(ten[0]!.cookie) })
  const round = async (what: () => Promise<unknown>) => {
    let told = 0, bytes = 0; const sent: number[] = [], took: Record<string, number[]> = { heard: [], boot: [], parts: [], page: [], back: [] }, words: Record<string, number> = {}, wrong: Record<string, number> = {}
    const get = async (kind: string, cookie: string, path: string) => { const from = performance.now(); sent.push(from); const answer = await asks(cookie, path), text = await answer.text(); took[kind]!.push(ms(from)); bytes += text.length; if (!answer.ok) throw new Error(`${kind} ${answer.status}`); return JSON.parse(text) }
    const lines = await Promise.all(ten.map(async ({ cookie }, n) => { const from = await nowAt(cookie), ear = new AbortController(); let ready!: () => void; const there = new Promise<void>((done) => { ready = done }); const word = (async () => { const answer = await fetch(`${url}/api/follow?${old ? '' : 'paged=1&'}tab=${which}${n}&from=${from}`, { headers: { cookie }, signal: ear.signal }); if (!answer.ok) return `${answer.status}`; let text = ''; for await (const some of answer.body!.pipeThrough(new TextDecoderStream())) { text += some; ready(); const said = /^event: (reset|all)$/m.exec(text)?.[1]; if (said === 'reset' || (said && text.endsWith('\n\n'))) { bytes += text.length; return said } if (text.length > 1e6 && !said) text = '' } return 'ended' })().catch(String).finally(() => ready()); await there; return { word, stop: () => ear.abort() } }))
    const began = performance.now(); await what(); const saveTook = ms(began)
    await Promise.all(lines.map(async (line, n) => { const word = await Promise.race([line.word, wait(20_000).then(() => 'nothing')]); words[word] = (words[word] ?? 0) + 1; line.stop(); told ||= performance.now(); took.heard!.push(ms(began)); if (word === 'reset') { if (spread) await wait(Math.random() * spread); for (let tries = 0; tries < 20; tries += 1) try { const { cookie } = ten[n]!, boot = await get('boot', cookie, '/boot?parts=1') as Opening; await get('parts', cookie, `/parts?key=${encodeURIComponent(boot.parts!)}`); let cursor: string | null = boot.counts?.order ? `${boot.parts}:order:0` : null; while (cursor) cursor = (await get('page', cookie, `/k/order?limit=2000&cursor=${encodeURIComponent(cursor)}`) as { nextCursor: string | null }).nextCursor; break } catch (error) { const key = String(error).slice(0, 60); wrong[key] = (wrong[key] ?? 0) + 1; await wait(500 + Math.random() * 500) } } took.back!.push(ms(began)) }))
    return { theSaveItself: saveTook, words, askedInAll: sent.length, askedInTheFirst100ms: sent.filter((one) => one - told < 100).length, askedInTheFirstSecond: sent.filter((one) => one - told < 1000).length, mb: Math.round(bytes / 1e5) / 10, ...Object.fromEntries(Object.entries(took).filter(([, all]) => all.length).map(([kind, all]) => [kind, line(all)])), wrong }
  }
  const moves = async () => { const one = customers[0]!, mine = ten.find(({ id }) => id === one.values['load-whose'])!, to = ids.find((id) => id !== mine.id)!, made = sets(one, to); try { await put(mine.cookie, [{ ...made, by: mine.id }]) } catch (error) { say(`${which} the seller may not, so the owner does it`, String(error)); await put(owner.cookie, [{ ...made, id: `${made.id}-o` }]) } one.values['load-whose'] = to }
  const both = async () => { const moved = await round(moves); await wait(1000); const changed = await round(() => put(owner.cookie, [change('role', role.id, own, less)])); await put(owner.cookie, [change('role', role.id, less, own)]); return { moved, changed } }
  await phase(`${which} ten sellers' pages open${old ? ', from before' : ''}: a customer moves, then a role changes${spread ? `, back within ${spread} ms` : ''}`, () => busy, () => till(both()))
  if (!skip.includes('beside')) await phase(`${which} the same, with one large report and one backup`, () => busy, () => till(Promise.all([both(), report(), backup(`${which}.db`)]).then(([one, ...rest]) => ({ ...one, reportAndBackupSeconds: rest.map(({ seconds, code }) => [seconds, code]) }))))
  await put(owner.cookie, [change('role', role.id, own, role)])
}
/** One order after another, by one person. */
const saves = async (many: number, tag: string) => { const all: number[] = []; for (let n = 0; n < many; n += 1) { const from = performance.now(); await put(people[1]!.cookie, [plainOrder(`one-${tag}-${process.pid}-${n}`, people[1]!.id)]); all.push(ms(from)) } return line(all) }
if (only.includes('I')) {
  const before = { memoryMb: memory(it).now, saves: await saves(40, 'i0') }, opens = async (many: number) => { for (let n = 0; n < many; n += 1) { const answer = await asks(people[n % 11]!.cookie, '/boot?parts=1'); if (!answer.ok) throw new Error(`${answer.status}`); await answer.text() } }
  await opens(1); const one = memory(it).now; await opens(63); const held = memory(it).now, during = await saves(40, 'i64'), after = memory(it).now
  say('I openings held at once', { before, withOne: { memoryMb: one }, with64: { memoryMb: held, saves: during, memoryAfterMb: after } })
}
if (only.includes('J')) {
  // Each builds one person's whole business in memory. What it takes, and how long somebody who saves meanwhile waits.
  const beside = async (what: string, run: () => Promise<Response>) => { const before = memory(it), waits: number[] = []; let ends = false; const others = (async () => { for (let n = 0; !ends; n += 1) { const from = performance.now(); await put(people[1]!.cookie, [plainOrder(`j-${what.replace(/\W/g, '')}-${process.pid}-${n}`, people[1]!.id)]); waits.push(ms(from)); await wait(50) } })(); await wait(300); const from = performance.now(); let said = ''; try { const answer = await run(), body = await answer.arrayBuffer(); said = `${answer.status}, ${Math.round(body.byteLength / 1000)} kB${answer.ok ? '' : ` ${Buffer.from(body).toString('utf8').slice(0, 160)}`}` } catch (error) { said = String(error) } const took = Math.round(ms(from)); ends = true; await others; say(`J ${what}`, { ms: took, said, savesMeanwhile: line(waits), memoryBeforeMb: before.now, memoryAfterMb: memory(it) }) }
  const bot = `load-bot-${process.pid}`
  await put(owner.cookie, [{ id: `c-${bot}`, of: 'person', item: bot, at: Date.now(), by: boss, was: null, now: { id: bot, name: 'Made-up helper', role: '', team: '', email: '', access: 'member', roles: [newIdOf(mark, 'role', 'r1')], agent: { does: 'work', leash: {} }, boss: first.id } }]).catch((error) => say('J no helper', String(error)))
  const made = await (await asks(owner.cookie, '/keys', { method: 'POST', body: JSON.stringify({ agent: bot, name: 'load' }) })).json() as { key?: string; why?: string }; if (!made.key) say('J no key', { why: made.why, has: Object.keys(made) })
  const talk = (method: string) => fetch(`${url}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${made.key}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: {} }) })
  if (made.key) { await beside('an AI seat, opened', () => talk('tools/list')); await beside('the same AI seat, once more', () => talk('tools/list')) }
  await beside('one print page', () => asks(owner.cookie, `/paper?of=order&id=${newIdOf(mark, 'order', 'd0000123')}`))
  const rules = (await (await asks(owner.cookie, '/k/agenda?limit=10')).json() as { rows?: { id: string }[] }).rows?.find((one) => one.id === 'agenda')
  await put(owner.cookie, [{ id: `c-agenda-${process.pid}`, of: 'agenda', item: 'agenda', at: Date.now(), by: boss, was: rules ?? null, now: { ...defaultRules, ...rules, phone: true } }]).catch((error) => say('J no calendar', String(error)))
  await beside('one calendar feed', () => asks(owner.cookie, '/cal/ics'))
}
if (only.includes('K')) {
  // Ten AI helpers. Each reading tool by one of them first, twice, while somebody saves; then all ten at once. What it takes, and how long the saves wait.
  const bots = await Promise.all(Array.from({ length: 10 }, async (_, n) => {
    const id = `load-ten-${process.pid}-${n}`
    await put(owner.cookie, [{ id: `c-${id}`, of: 'person', item: id, at: Date.now(), by: boss, was: null, now: { id, name: `Made-up helper ${n}`, role: '', team: '', email: '', access: 'member', roles: [newIdOf(mark, 'role', `r${1 + (n % 3)}`)], agent: { does: 'work', leash: { money: 'asks' } }, boss: first.id } }])
    return (await (await asks(owner.cookie, '/keys', { method: 'POST', body: JSON.stringify({ agent: id, name: 'load' }) })).json() as { key: string }).key
  }))
  // A cut line is something to be told of, and no end of the measuring.
  const use = (key: string, name: string, args: object) => askTool(key, name, args).catch((error) => { const cause = (error as { cause?: { code?: string; message?: string } }).cause; return `wrong: ${String(error)} ${cause?.code ?? ''} ${cause?.message ?? ''}, the server ${it.exitCode === null && it.signalCode === null ? 'lives' : `ended with ${it.exitCode ?? it.signalCode}`}` })
  const askTool = async (key: string, name: string, args: object) => { const answer = await fetch(`${url}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), said = await answer.json() as { result?: { isError?: boolean; content?: { text: string }[] }; error?: unknown }; const text = said.result?.content?.[0]?.text
    if (answer.ok && said.result?.isError && text === new TooMuch().message) return text
    return !answer.ok || !text || said.result?.isError || said.error ? `wrong: ${JSON.stringify(said).slice(0, 160)}` : `${text.length} letters` }
  let round = 0
  const beside = async (run: () => Promise<unknown>) => { const waits: number[] = []; let ends = false; round += 1; const others = (async () => { for (let n = 0; !ends; n += 1) { const from = performance.now(); await put(people[1]!.cookie, [plainOrder(`k-${round}-${process.pid}-${n}`, people[1]!.id)]); waits.push(ms(from)); await wait(20) } })(); await wait(150); const from = performance.now(), said = await run(), took = Math.round(ms(from)); await wait(150); ends = true; await others; return { took, saves: line(waits), said } }
  const some = newIdOf(mark, 'order', 'd0000123'), TOOLS: [string, object][] = [['look', {}], ['find', { words: 'kavo' }], ['find', { words: 'ka' }], ['rows', { table: 'Sản phẩm', most: 20 }], ['rows', { table: 'Khách hàng', words: 'kavo' }], ['open', { what: `order/${some}` }], ['open', { what: 'debts' }], ['open', { what: 'till' }], ['open', { what: '2026-12-24' }], ['order', {}], ['slip', {}], ['bank', {}], ['whose_yes', { about: 'bill', amount: 100 }], ['order', { who: 'Somebody', lines: [{ words: 'x', price: 1000 }]}], ['bill', { way: 'we_send', who: 'Somebody', lines: [{ words: 'x', price: 1000 }]}], ['put_rows', { table: 'Khách hàng', rows: [{ values: { 'Tên': 'Somebody new' } }]}], ['market', {}], ['others', {}]]
  say('K memory before', memory(it))
  for (const [name, args] of skip.includes('tools') ? [] : TOOLS) { const one = await beside(() => use(bots[0]!, name, args)), two = await beside(() => use(bots[0]!, name, args)); say(`K ${name} ${JSON.stringify(args).slice(0, 60)}`, { first: one.took, again: two.took, savesWorst: [one.saves.max, two.saves.max], said: two.said }) }
  say('K memory after one', memory(it))
  for (const [name, args] of [['look', {}], ['look', {}], ['find', { words: 'kavo' }]] as const) { const each: number[] = [], all = await beside(() => Promise.all(bots.map(async (key) => { const from = performance.now(), said = await use(key, name, args); each.push(ms(from)); return said }))); say(`K ten at once, ${name}`, { ...all, refused: (all.said as string[]).filter(one => one === new TooMuch().message).length, said: (all.said as string[]).filter((one) => one.startsWith('wrong')).slice(0, 2), each: line(each), memory: memory(it) }) }
  if (!skip.includes('rest')) { await wait(130_000); say('K memory two minutes later', memory(it)) }
}

await stop(it); { const said = new Map<string, number>(); for (const one of wrong().split('\n')) if (one && !/^\s+at /.test(one)) said.set(one.slice(0, 300), (said.get(one.slice(0, 300)) ?? 0) + 1); say('server said', said.size ? { ...Object.fromEntries([...said].slice(0, 12)), first: wrong().slice(0, 1200) } : 'nothing') }
const base = new DatabaseSync(db), rows = new Set((base.prepare("SELECT kind, id, value FROM items WHERE kind = 'order' AND id LIKE 'load-%'").all() as { id: string }[]).map((one) => one.id)); base.close()
const lost = [...saved].filter((one) => !rows.has(one)), late = [...unsure].filter((one) => rows.has(one))
say('saves', { answered: saved.size, rowsAfter: rows.size, lost: lost.length, refused: refused.length, noAnswer: unsure.size, noAnswerButThere: late.length, why: [...new Set(refused.map((one) => one.replace(/load-[\d-]+/g, 'load')))].slice(0, 6) })
// Every update starts the server anew, and then everybody comes back. How long each of them waits for a page they can use, spread over a minute and all in the
// same moment, while whoever is in already works on. The owner's figures come after the page.
if (only.includes('S')) for (const [name, apart] of [['in one minute', 5_500], ['in the same moment', 0]] as const) {
  // On the port it had: a browser is known by its address.
  env.PORT = new URL(url).port
  const back = await start(), order = Array.from({ length: 11 }, (_, n) => (n * 4) % 11), took: Record<string, number[]> = { save: [], orders: [], rows: [], find: [] }, usable: Record<string, number[]> = { owner: [], manager: [], seller: [] }, mine: string[] = []
  let ends = false, n = 0, figures = 0
  const over = async (what: number[] | undefined, path: string, cookie: string, how: RequestInit = {}) => { const from = performance.now(), answer = await fetch(`${back.url}/api${path}`, { ...how, headers: { cookie, origin: back.url, 'content-type': 'application/json', 'x-opening': 'preview' } }), text = await answer.text(); if (!answer.ok) throw new Error(`${path}: ${answer.status} ${text.slice(0, 200)} ${back.wrong().slice(-1500)}`); what?.push(ms(from)); return text }
  const began = stamp(), all = order.map(async (k, place) => {
    await wait(place * apart)
    const { id, cookie } = people[k]!, who = k === 10 ? 'owner' : /-s\d*[05]$/.test(id) ? 'manager' : 'seller', from = performance.now()
    const [first, opening] = await Promise.all([over(usable[who], '/newest', cookie), over(undefined, '/boot?parts=1', cookie)])
    const newest = JSON.parse(first) as { orders?: unknown[] }
    if (newest.orders?.length !== 100) throw new Error('Expected 100 visible orders on the first page')
    let soon = !!(JSON.parse(opening) as Opening).soon
    if (who === 'owner') { while (soon) soon = !!(JSON.parse(await over(undefined, '/figures', cookie)) as { soon?: string }).soon; figures = Math.round(ms(from)) }
    while (!ends && k !== 10) {
      const one = (n += 1), order = `load-back-${process.pid}-${apart}-${one}`, now = Date.now()
      await over(took.orders, '/k/order?limit=100', cookie); await wait(150); await over(took.find, `/find?q=MU-${1 + (one * 7919) % size.products}`, cookie); await wait(150)
      await over(took.save, '/changes', cookie, { method: 'POST', body: JSON.stringify({ changes: [{ id: `c-${order}`, of: 'order', item: order, at: now, by: id, was: null, now: { id: order, number: `B${process.pid}-${apart}-${one}`, who: 'Made-up buyer', lines: [{ id: `${order}-1`, words: 'Made-up line', count: 1, price: 50_000_000, tax: '10' }], taxIn: true, currency: 'VND', state: 'confirmed', steps: [{ id: `${order}-s`, to: 'confirmed', by: id, at: now }], by: id, at: now } }] }) }); mine.push(order)
      await wait(150); await over(took.rows, '/k/row?limit=100', cookie); await wait(400)
    }
  })
  await wait(11 * apart + 20_000); ends = true; await Promise.all(all); windowed(`S everybody back ${name}`, began)
  const kept = memory(back.it); await stop(back.it)
  const base = new DatabaseSync(db, { readOnly: true }), there = base.prepare("SELECT 1 FROM items WHERE kind = 'order' AND id = ?"), gone = mine.filter((one) => !there.get(one)).length; base.close()
  say(`S everybody back ${name}`, { started: back.ms, usable, ownersFigures: figures, ...Object.fromEntries(Object.entries(took).map(([what, all]) => [what, line(all)])), saved: mine.length, lost: gone, memoryMb: kept })
}
// What cleaning the file after an erase costs, with nobody there. The server stands still for as long (`server/clean-file.ts`).
if (process.env.REWRITE) { const base = new DatabaseSync(db), took: Record<string, number> = {}; base.exec('PRAGMA synchronous = FULL; PRAGMA secure_delete = ON'); for (const [what, sql] of [['searchMs', "INSERT INTO items_fts(items_fts) VALUES('rebuild')"], ['fileMs', 'VACUUM'], ['logMs', 'PRAGMA wal_checkpoint(TRUNCATE)']] as const) { const from = performance.now(); if (what === 'logMs') base.prepare(sql).all(); else base.exec(sql); took[what] = ms(from) } base.close(); say('the file written anew', { ...took, mb: mb(db) }) }
if (!skip.includes('history')) { const keep = sqliteKeep(data); say('history after', await keep.checkLog()); await keep.close() }
keepIt(); process.exit(0)
