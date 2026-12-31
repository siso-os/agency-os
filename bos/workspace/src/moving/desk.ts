// origin: siso build. Moving a business in from the page. It does nothing of its own to the business: it runs the same commands as the command line
// (`command.ts`), each in a process of its own so that people are answered meanwhile, makes a whole copy before anything is written, and has the
// server step aside (`server/aside.ts`) for as long as somebody has to be alone with the file.
import { spawn } from 'node:child_process'
import { closeSync, existsSync, ftruncateSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, statfsSync, writeFileSync, writeSync } from 'node:fs'
import { constants, setPriority } from 'node:os'
import { join } from 'node:path'
import { copiesOf } from '../server/keep.ts'
import { first, hasMoving } from './move.ts'
import { PIECE, type Did, type Looked, type MoveDoes, type MovingNow } from './names.ts'
import { look } from './run.ts'

/** Runs one command and gives what it says. Throws with its own plain words when it could not. */
export type Runs = (args: readonly string[]) => Promise<string>
/** Said to the owner, in both languages. */
export class Cannot extends Error { status: number; vi: string; constructor(status: number, en: string, vi: string) { super(en); this.status = status; this.vi = vi } }

const MOST = 4 * 1024 ** 3, /** Nothing came for so long: whoever sent it has stopped. */ SENDING = 120_000, LONGEST = 2 * 3_600_000, SAID = 16 * 1024 * 1024, COPIES = 3, COPY = /^before-moving-\d{8}-\d{6}\.db$/
const stamp = (at: number) => new Date(at).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
/** Named by the second it was made; one that is taken goes to the next, so a move and taking it back in one second each have theirs. */
function nextCopy(where: string, at: number): string { let name: string; do { name = `before-moving-${stamp(at)}.db`; at += 1000 } while (existsSync(join(where, name))); return name }

/** The commands as the built server has them, below everybody who works in the business. */
export const besideIt = (start: string, data: string): Runs => (args) => new Promise((done, fail) => {
  // What npm or an update handed this server is about this server, and not about a command of it.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^npm_|^FOLLOW_|^APP_VERSION$|^NODE_CHANNEL/.test(name)))
  const child = spawn(process.execPath, [...process.execArgv, start, ...args], { env: { ...env, DATA: data }, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = '', wrong = ''
  const writes = !args.includes('--dry') && args[0] !== 'backup' && args[0] !== 'move-back'
  if (writes && child.pid) { mkdirSync(join(data, 'moving'), { recursive: true, mode: 0o700 }); writeFileSync(pidOf(data), String(child.pid), { mode: 0o600 }) }
  const ends = setTimeout(() => child.kill('SIGKILL'), LONGEST)
  try { if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW) } catch { /* it runs all the same */ }
  child.stdout.setEncoding('utf8').on('data', (part: string) => { out += part; if (out.length > SAID) child.kill('SIGKILL') })
  child.stderr.setEncoding('utf8').on('data', (part: string) => { wrong = (wrong + part).slice(-4000) })
  child.on('error', (error) => { clearTimeout(ends); fail(error) })
  child.on('close', (code) => { clearTimeout(ends); if (writes) rmSync(pidOf(data), { force: true }); if (code === 0) done(out.trim()); else fail(new Error(wrong.trim() || `It stopped (${code ?? 'killed'}).`)) })
})

/** Which process is alone with the business now. A server that is started meanwhile waits for it: it would read the business as it was and write that back. */
const pidOf = (data: string) => join(data, 'moving', 'pid')
const lives = (pid: number): boolean => {
  if (pid === process.pid) return false
  try { process.kill(pid, 0) } catch { return false }
  // The number may be somebody else's by now. Where that can be seen, it is.
  try { return /(move-in|move-undo|\0back\0)/.test(readFileSync(`/proc/${pid}/cmdline`, 'utf8')) } catch { return !existsSync('/proc/self/cmdline') }
}
export async function othersDone(data: string, most = LONGEST): Promise<void> {
  const until = Date.now() + most
  // It may take its note away between two looks: then it is through.
  const alive = () => { try { return lives(Number(readFileSync(pidOf(data), 'utf8'))) } catch { return false } }
  while (alive() && Date.now() < until) await new Promise((done) => setTimeout(done, 500))
  rmSync(pidOf(data), { force: true })
}
export interface MovingDesk {
  now(): MovingNow
  piece(of: { name: string; mark: string; size: number }, at: number, bytes: Uint8Array, who?: string): MovingNow
  drop(): MovingNow
  would(what: 'in' | 'undo', how: { leave?: readonly string[]; keep?: boolean }): MovingNow
  does(what: 'in' | 'undo' | 'back', copy?: string): MovingNow
  changes(): MovingNow
  /** The file of changes, when there is one. */ changed(): string | null
  /** Whatever runs now, to its end. */ idle(): Promise<void>
}
/** `aside`: the business is shut while `work` runs, and opened again whatever came of it. */
export function movingDesk({ data, runs, aside, now = Date.now }: { data: string; runs: Runs; aside: <T>(work: () => Promise<T>) => Promise<T>; now?: () => number }): MovingDesk {
  const place = join(data, 'moving'), file = join(place, 'in.jsonl'), part = join(place, 'in.part'), back = join(place, 'changes.jsonl'), notes = join(place, 'now.json')
  type Notes = Pick<MovingNow, 'file' | 'look' | 'last' | 'changes'> & { /** Begun, and not yet known how it went. */ begun?: Did }
  const none: Notes = { file: null, look: null, last: null, changes: null }
  let kept: Notes = none, doing: MovingNow['doing'] = null, running: Promise<void> = Promise.resolve()
  try { kept = { ...none, ...(JSON.parse(readFileSync(notes, 'utf8')) as Partial<Notes>) } } catch { /* nothing was noted yet */ }
  const note = (more: Partial<Notes>) => {
    kept = { ...kept, ...more }
    mkdirSync(place, { recursive: true, mode: 0o700 }); writeFileSync(`${notes}.new`, JSON.stringify(kept), { mode: 0o600 }); renameSync(`${notes}.new`, notes)
  }
  // The server was stopped in the middle of it: what is in the business says how it went, and not this.
  if (kept.begun) { const { begun, ...rest } = kept; kept = rest; note({ last: { ...begun, stopped: true }, look: null }) }
  const copies = () => { const where = copiesOf(data); return (existsSync(where) ? readdirSync(where) : []).filter((one) => COPY.test(one)).map((name) => ({ name, at: Math.round(statSync(join(where, name)).mtimeMs) })).sort((a, z) => (a.name < z.name ? 1 : -1)) }
  const came = (): MovingNow['came'] => { try { return look(data, (run) => { const one = hasMoving(run) ? first(run, 'SELECT source, at FROM moving_runs WHERE undone IS NULL ORDER BY run DESC LIMIT 1') : undefined; return one ? { source: String(one.source), at: Number(one.at) } : null }) } catch { return null } }
  const whole = () => !!kept.file && kept.file.bytes === kept.file.size
  let sends: { who: string; at: number } | undefined
  const free = () => { if (doing) throw new Cannot(409, 'Something runs here already. Wait until it is through.', 'Đang có việc chạy ở đây. Hãy chờ xong.') }
  const room = (need: number) => { const { bavail, bsize } = statfsSync(data); if (bavail * bsize < need) throw new Cannot(507, `There is not enough room on the server for this: ${Math.ceil(need / 1024 ** 2)} MB are needed.`, `Máy chủ không đủ chỗ trống: cần ${Math.ceil(need / 1024 ** 2)} MB.`) }
  /** The business as it stands, counted with what is not in the one file yet. */
  const size = () => ['', '-wal'].reduce((all, end) => all + (existsSync(join(data, `business.db${end}`)) ? statSync(join(data, `business.db${end}`)).size : 0), 0)
  const desk: MovingDesk = {
    now: () => ({ file: kept.file, look: kept.look, last: kept.last, changes: kept.changes, doing, came: doing && doing.what !== 'look' ? null : came(), copies: copies() }),
    piece(of, at, bytes, who = '') {
      free()
      if (!of.name || of.name.length > 200 || !of.mark || of.mark.length > 300 || !Number.isSafeInteger(of.size) || of.size < 1 || !Number.isSafeInteger(at) || at < 0 || !bytes.length || bytes.length > PIECE || at + bytes.length > of.size) throw new Cannot(400, 'That could not be read.', 'Không đọc được nội dung này.')
      if (of.size > MOST) throw new Cannot(413, 'This file is larger than 4 GB. Bring it in from the command line.', 'Tệp lớn hơn 4 GB. Hãy chuyển vào bằng dòng lệnh.')
      const same = kept.file?.mark === of.mark && kept.file.size === of.size
      // Its answer got lost on the way, so the page sends it once more: it lies here already.
      if (at && same && at + bytes.length <= kept.file!.bytes) return desk.now()
      if (!at && sends && sends.who !== who && kept.file && kept.file.bytes < kept.file.size && now() - sends.at < SENDING) throw new Cannot(409, 'Somebody else is sending a file here just now. Wait until it is through.', 'Có người khác đang gửi tệp ở đây. Hãy chờ xong.')
      if (at && (!same || kept.file!.bytes !== at)) throw new Cannot(409, 'A piece of the file is missing. Choose the file again.', 'Thiếu một phần của tệp. Hãy chọn lại tệp.')
      if (!at) { room(of.size * 1.1); mkdirSync(place, { recursive: true, mode: 0o700 }); rmSync(file, { force: true }) }
      // Written where it belongs, not at the end: a piece that comes twice lies there once.
      const to = openSync(part, at ? 'r+' : 'w', 0o600)
      try { ftruncateSync(to, at); for (let n = 0; n < bytes.length;) n += writeSync(to, bytes, n, bytes.length - n, at + n) } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw new Cannot(507, 'The server is full. Make room on it, then go on from here.', 'Máy chủ đã đầy. Hãy dọn chỗ trống rồi gửi tiếp.'); throw error } finally { closeSync(to) }
      sends = { who, at: now() }
      const got = at + bytes.length
      if (got === of.size) renameSync(part, file)
      note({ file: { name: of.name, mark: of.mark, bytes: got, size: of.size }, look: null })
      return desk.now()
    },
    drop() { free(); rmSync(file, { force: true }); rmSync(part, { force: true }); note({ file: null, look: null }); return desk.now() },
    would(what, { leave = [], keep = false }) {
      free()
      if (what === 'in' && !whole()) throw new Cannot(409, 'Choose the file first.', 'Hãy chọn tệp trước.')
      const names = [...new Set(leave)]; if (names.some((one) => !/^[a-z]+\/[^,]{1,200}$/.test(one))) throw new Cannot(400, 'That could not be read.', 'Không đọc được nội dung này.')
      if (names.join(',').length > 100_000) throw new Cannot(413, 'Too many lines to leave out. Put them right in the old system first.', 'Quá nhiều dòng để bỏ lại. Hãy sửa trong hệ thống cũ trước.')
      const args = what === 'in' ? ['move-in', file, '--dry', '--json', ...(names.length ? ['--leave', names.join(',')] : [])] : ['move-undo', '--dry', '--json', ...(keep ? ['--keep'] : [])]
      run('look', async () => {
        const base = what === 'in' ? { what, at: now(), leave: names } : { what, at: now(), keep }
        try { note({ look: { ...base, ...(JSON.parse(await runs(args)) as object) } as Looked }) } catch (error) { note({ look: { ...base, ok: false, words: (error as Error).message } as Looked }) }
      })
      return desk.now()
    },
    does(what, copy) {
      free()
      const seen = kept.look, where = copiesOf(data)
      if (what !== 'back' && (seen?.what !== what || !seen.ok)) throw new Cannot(409, 'Look at it first: nothing is written that was not looked at.', 'Hãy xem trước: chưa xem thì chưa ghi gì.')
      if (what === 'back' && (!copy || !copies().some((one) => one.name === copy))) throw new Cannot(404, 'That copy is not here any more.', 'Bản sao đó không còn ở đây.')
      // A copy of what is here, and what comes: the file, and about as much again for what finds things in it.
      room(size() * 2.5 + (what === 'in' ? kept.file!.size * 3 : 0))
      const args = what === 'back' ? ['back', join(where, copy!)] : what === 'in' ? ['move-in', file, '--json', ...(seen?.what === 'in' && seen.leave.length ? ['--leave', seen.leave.join(',')] : [])] : ['move-undo', '--json', ...(seen?.what === 'undo' && seen.keep ? ['--keep'] : [])]
      run(what === 'back' ? 'back' : 'copy', async () => {
        const did: Did = { what, at: now(), ok: false }
        try {
          if (what !== 'back') { did.copy = nextCopy(where, now()); await runs(['backup', join(where, did.copy)]); doing = { what, since: now() } }
          note({ begun: did })
          const said = await aside(() => runs(args))
          Object.assign(did, what === 'back' ? { ok: true, copy } : JSON.parse(said)); did.at = now()
        } catch (error) { did.ok = false; did.words = (error as Error).message }
        // What was looked at is not so any more, whichever way it went.
        note({ begun: undefined, last: did, look: null, ...(did.ok ? { changes: null } : {}) })
        if (did.ok && what === 'in') { rmSync(file, { force: true }); note({ file: null }) }
        for (const old of copies().slice(COPIES)) rmSync(join(where, old.name), { force: true })
      })
      return desk.now()
    },
    changes() {
      free(); room(size())
      run('changes', async () => {
        const fresh = `${back}.new`; mkdirSync(place, { recursive: true, mode: 0o700 }); rmSync(fresh, { force: true })
        try { const said = JSON.parse(await runs(['move-back', fresh, '--json'])) as { back: NonNullable<MovingNow['changes']>['back'] }; renameSync(fresh, back); note({ changes: { at: now(), bytes: statSync(back).size, back: said.back } }) } catch (error) { rmSync(fresh, { force: true }); note({ changes: { at: now(), bytes: 0, words: (error as Error).message } }) }
      })
      return desk.now()
    },
    changed: () => (kept.changes?.bytes && existsSync(back) ? back : null),
    idle: () => running,
  }
  /** Begins, and does not wait: the page asks how it stands. */
  function run(what: MoveDoes, work: () => Promise<void>): void {
    doing = { what, since: now() }
    running = work().catch((error) => { console.error(error) }).finally(() => { doing = null })
  }
  return desk
}
