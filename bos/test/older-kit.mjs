// The kit a client's app was made with before the one check came: `client-gets-checks.test.ts` lays it out of this repository's own git.
// A CI checkout holds no files of old commits and its tests hold no login, so `ci-run.mjs` fetches them first, while it has one.
import { spawnSync } from 'node:child_process'
import { basename, resolve } from 'node:path'

export const OLDER_KIT = process.env.CLIENT_CHECK_OLDER ?? '43d7a3ede3e'
/** The kit, and what lies beside it: the Library and the Vietnamese keyboard. */
export const OLDER_FOLDERS = [basename(resolve(import.meta.dirname, '../..')), 'data-os', 'pack-vn-sea'].map((one) => `packages/${one}`)

/** The public copy has a history of its own: its check machines name its first version here, the oldest kit an app can have from it. They hold the newest only, so it is fetched, once. */
export const FIRST_PUBLIC = process.env.FIRST_PUBLIC || undefined
export function fetchFirstPublic(root) {
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120_000 })
  if (git('archive', '-o', '/dev/null', FIRST_PUBLIC).status === 0) return
  const done = git('fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--depth=1', 'origin', FIRST_PUBLIC)
  if (done.status !== 0) throw new Error(`the first public version could not be fetched: ${(done.stderr || String(done.error ?? '')).trim().slice(-300)}`)
}

/** Brings what this checkout lacks of those folders at that commit, in one fetch. The login (GH_TOKEN) is passed to git's child only, never written down. */
export function fetchOlderKit(root, { commit = OLDER_KIT, folders = OLDER_FOLDERS, env = process.env } = {}) {
  const git = (args, more = {}) => {
    const done = spawnSync('git', ['-C', root, ...args], { env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300_000, ...more })
    if (done.status !== 0) throw new Error(`git ${args.find((one) => !one.startsWith('-') && !one.includes('='))}: ${(done.stderr || String(done.error ?? '')).trim().slice(-300)}`)
    return done.stdout
  }
  const lacking = git(['rev-list', '--objects', '--missing=print', ...folders.map((one) => `${commit}:${one}`)]).split('\n').filter((line) => line.startsWith('?')).map((line) => line.slice(1))
  if (!lacking.length) return 0
  const login = env.GH_TOKEN ? ['-c', 'credential.helper=', '-c', 'credential.helper=!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f'] : []
  git([...login, 'fetch', 'origin', '--quiet', '--no-tags', '--no-write-fetch-head', '--filter=blob:none', '--stdin'], { input: `${lacking.join('\n')}\n` })
  return lacking.length
}
