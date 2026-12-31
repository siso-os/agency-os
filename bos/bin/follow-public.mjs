#!/usr/bin/env node
// Keeps an app at the newest public Agency OS whose checks are green, with nobody there:
//   node blocks/bos/bin/follow-public.mjs <the app's git folder> [--look] [--again]
// One call is one round, for a timer. `own/follow-public.json` in the app says where from and how this machine puts a build in place:
//   {"from": "owner/repo", "look": ["ops/dev", "look"], "install": ["ops/dev", "update"], "hours": 12, "note": {"in": "ops/notes", "says": "…"}}
// The new kit is laid in a folder beside the app, committed and built there. `look` has to agree, `install` puts it in place and has to put the
// old one back when the new one does not answer. Only after that does the app's own branch move. --look stops before `install`.
// {"after": "trial"} takes only the version that the app of that name beside this one took by itself: a trial gets it first, the real one later.
// Whatever a person would have to decide stops it: a file that both sides changed, a red build, a `look` that finds something. It then says why
// in `<app>.follow.json` and leaves that version alone until a newer one is green, or somebody says --again.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { readLock } from './laid.mjs'

const SHA = /^[0-9a-f]{40}$/

/** The last commit of the public main whose whole suite passed. '' when none has. */
export async function newestGreen(repo, ask = fetch) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=1`
  const answer = await ask(url, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) })
  if (!answer.ok) throw Error(`GitHub answered ${answer.status}`)
  const sha = (await answer.json()).workflow_runs?.[0]?.head_sha ?? ''
  if (sha && !SHA.test(sha)) throw Error('GitHub named no commit')
  return sha
}

/** The version that another app in the same folder runs, taken by a round of its own. A trial that has stood still for three days vouches for nothing. */
function trialRuns(trial, now) {
  const at = `${trial}.follow.json`; if (!existsSync(at)) throw Error(`${basename(trial)} has not followed the public repo yet, and this app waits for it`)
  const said = JSON.parse(readFileSync(at, 'utf8'))
  if (now - Date.parse(said.at) > 3 * 86_400_000) throw Error(`${basename(trial)} has not looked for a new version since ${said.at}, and this app waits for it`)
  return SHA.test(said.runs ?? '') ? said.runs : ''
}

function run(what, cwd, [command, ...args], minutes = 2) {
  const { NODE_ENV, ...env } = process.env // a production one leaves out what the build needs
  const done = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: minutes * 60_000, maxBuffer: 1 << 28 })
  if (done.status === 0) return done.stdout.trim()
  const said = `${done.stdout ?? ''}\n${done.stderr ?? ''}`.trim().split('\n').slice(-15).join('\n')
  throw Error(`${what}: ${done.error?.code === 'ETIMEDOUT' ? `not ready after ${minutes} minutes` : said || done.error?.message}`)
}

/** One round. Says what came of it: `current`, `later`, `held`, `ready` (with --look) or `updated`. */
export async function round(folder, { look = false, again = false, ask = fetch, kitUrl, now = Date.now() } = {}) {
  const app = realpathSync(resolve(folder)), config = JSON.parse(readFileSync(join(app, 'own/follow-public.json'), 'utf8'))
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.from ?? '') || !Array.isArray(config.look) || !Array.isArray(config.install)) throw Error('own/follow-public.json needs "from", "look" and "install"')
  const beside = join(dirname(app), basename(app)), record = `${beside}.follow.json`, kit = `${beside}.kit`, next = `${beside}.next`
  const was = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : {}
  const say = (state, more = {}) => {
    const said = { ...was, ...more, state, at: new Date(now).toISOString() }
    if (state !== 'held') delete said.why
    writeFileSync(`${record}.new`, `${JSON.stringify(said, null, 1)}\n`, { mode: 0o600 }); renameSync(`${record}.new`, record)
    return said
  }
  const git = (at, ...args) => run(`git ${args[0]}`, at, ['git', ...args], 10)
  const sha = config.after ? trialRuns(join(dirname(app), basename(config.after)), now) : await newestGreen(config.from, ask)
  if (!sha || sha === was.runs) return say('current')
  if (sha === was.tried && was.why && !again) return say('held')
  if (!look && !again && was.updated && now - Date.parse(was.updated) < (config.hours ?? 12) * 3_600_000) return say('later')

  const clear = () => { spawnSync('git', ['-C', app, 'worktree', 'remove', '--force', next]); rmSync(next, { recursive: true, force: true }); spawnSync('git', ['-C', app, 'worktree', 'prune']) }
  try {
    if (git(app, 'status', '--porcelain')) throw Error('The app has changes that are in no commit')
    if (!existsSync(kit)) git(dirname(app), 'clone', '--quiet', '--no-checkout', kitUrl ?? `https://github.com/${config.from}.git`, kit)
    git(kit, 'fetch', '--quiet', 'origin', 'main'); git(kit, 'checkout', '--quiet', '--force', '--detach', sha)
    clear(); git(app, 'worktree', 'add', '--quiet', '--detach', next, 'HEAD')
    run('Laying the new kit', next, [process.execPath, '--no-warnings', join(kit, 'bos/bin/update-os.mjs'), next], 10)
    const open = Object.keys(readLock(next)?.open ?? {})
    if (open.length) throw Error(`Changed here and in the kit, so somebody has to choose: ${open.join(', ')}`)
    if (config.note) {
      mkdirSync(join(next, config.note.in), { recursive: true })
      writeFileSync(join(next, config.note.in, `${new Date(now).toISOString().slice(0, 10)}-${sha.slice(0, 7)}.md`), `${config.note.says}\n`)
    }
    run('npm install', next, ['npm', 'install', '--no-audit', '--no-fund', '--ignore-scripts'], 15)
    git(next, 'add', '--all', '.') // the folder was made a moment ago, for this alone
    git(next, '-c', 'user.name=Agency OS', '-c', 'user.email=updates@localhost', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', `Agency OS as of ${new Date(now).toISOString().slice(0, 10)}: ${config.from} at ${sha}`)
    run('The build', next, ['npm', 'run', 'build'], 30)
    run('The look before it', next, config.look, 10)
    if (look) return say('ready', { ready: sha })
    run('Putting it in place', next, config.install, 15)
    git(app, 'merge', '--quiet', '--ff-only', git(next, 'rev-parse', 'HEAD'))
    return say('updated', { runs: sha, tried: sha, updated: new Date(now).toISOString(), app: git(app, 'rev-parse', 'HEAD') })
  } catch (error) {
    return say('held', { tried: sha, why: error.message })
  } finally { clear() }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { look: { type: 'boolean' }, again: { type: 'boolean' } } })
  if (positionals.length !== 1) { console.error('Say which app: follow-public.mjs <its git folder>'); process.exit(2) }
  // The kernel lets go of this lock when the process ends, however it ends.
  const lock = new DatabaseSync(`${resolve(positionals[0])}.follow.lock`)
  try { lock.exec('BEGIN IMMEDIATE') } catch { console.log('The round before this one is still at work.'); process.exit(0) }
  try {
    const { state, tried, runs, why } = await round(positionals[0], values)
    console.log(`${new Date().toISOString()} ${state} ${(state === 'held' ? tried : runs) ?? ''}${why ? `\n${why}` : ''}`)
    process.exitCode = state === 'held' ? 1 : 0
  } catch (error) { console.error(`${new Date().toISOString()} ${error.message}`); process.exitCode = 1 } finally { lock.close() }
}
