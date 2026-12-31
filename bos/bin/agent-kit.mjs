// SISO Bedrock's Agent Kit in a made app: the guards that stand between an agent and a secret, a live machine or a file that is not
// its own to write, its skills, and its doctor. Skipped, with one sentence, on a machine without Bedrock.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { hash, readLock, writeLock } from './laid.mjs'

export const LOOK = 'Look at it: `npm run see -- open orders --phone`, then `npm run see`, `npm run see -- click "New order"`, `npm run see -- shot` and `npm run see -- close`. Use a page name from `npm run see -- pages`. Sample data only by default.'
export const STAMPED = 'kit.lock'
/** The kit owns AGENTS.md and .gitignore, to the letter. AGENTS.md sends the reader on to MAP.md, which is the app's own: our guide. */
export function guideIn(folder, words = readFileSync(join(folder, 'AGENTS.md'), 'utf8')) { rmSync(join(folder, 'AGENTS.md')); writeFileSync(join(folder, 'MAP.md'), words + ABOUT) }
/** A folder git leaves alone by itself, whatever the .gitignore of the app says: what a business keeps never goes into git. */
export const unseen = (folder) => { mkdirSync(folder, { recursive: true, mode: 0o700 }); writeFileSync(join(folder, '.gitignore'), '*\n') }

const ABOUT = `
## The Agent Kit

\`AGENTS.md\`, \`.agents/\`, \`.claude/\`, \`.github/\` and \`gates.config.json\` are Bedrock's, listed in \`${STAMPED}\`; \`node .agents/siso-kit.ts sync .\` brings
newer ones. Its guards hold for every agent that works here. Before an agent is done, \`npm run check:fast\` has to pass: the types and the tests of
the pieces taken from Bedrock. \`npm run doctor\` reads what is this business's own by Bedrock's rules, and says in one line how much it left out: the
workspace in \`src/\` and \`blocks/\`, while nobody changes it. \`npm run verify\` is what GitHub checks.
`
/** Puts it in a workspace that was just laid down. Answers with the sentence to print. */
export function agentKit(folder, id, bedrock = process.env.KIT_BEDROCK) {
  const kit = join(bedrock ?? '', 'bin/siso-kit.ts'), at = (path) => join(folder, path)
  if (!bedrock || !existsSync(kit)) return 'Agent Kit was left out: Bedrock is not on this machine (KIT_BEDROCK says where it is).'
  const ours = ['AGENTS.md', '.gitignore', 'CLAUDE.md'].map((path) => [path, readFileSync(at(path), 'utf8')]), name = `${/^[a-z]/.test(id) ? '' : 'os-'}${id}`.slice(0, 64), had = existsSync(at('packages/app'))
  guideIn(folder)
  if (!existsSync(at('gates.local.json'))) writeFileSync(at('gates.local.json'), `${JSON.stringify({ layout: { slices: ['own/*'] } }, null, 2)}\n`)
  const { status, stderr } = spawnSync(process.execPath, ['--no-warnings', kit, 'init', folder, '--name', name, '--role', 'client', '--no-git'], { encoding: 'utf8', timeout: 60_000 })
  if (status !== 0 || !existsSync(at(STAMPED))) {
    for (const [path, body] of ours) writeFileSync(at(path), body)
    rmSync(at('MAP.md')); return `Agent Kit was left out: Bedrock would not put it in (${(stderr || 'no answer').trim().split('\n')[0]}).`
  }
  if (!had) rmSync(at('packages/app'), { recursive: true, force: true }) // the kit's example of a first module
  unseen(at('data'))
  const own = JSON.parse(readFileSync(at('package.json'), 'utf8'))
  // Its `test` stays as the kit wrote it: the business runs it with no Bedrock beside it, and Bedrock's own wrapper asks for one.
  own.scripts = { ...own.scripts, typecheck: 'tsc --noEmit', 'check:fast': 'npm run typecheck && npm test', verify: 'node .agents/siso-kit.ts verify .',
    doctor: 'node .agents/siso-kit.ts doctor .' }
  writeFileSync(at('package.json'), `${JSON.stringify(own, null, 2)}\n`)
  const lock = readLock(folder), files = { ...lock.files, 'MAP.md': hash(readFileSync(at('MAP.md'))) }
  delete files['AGENTS.md']; writeLock(folder, { ...lock, files })
  return 'Agent Kit is in: its guards hold for every agent that works here. `npm run verify` is what GitHub checks.'
}
