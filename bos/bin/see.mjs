#!/usr/bin/env node
// One private socket per checkout. Only the worker owns the browser and dev server.
import { createHash, randomUUID } from 'node:crypto'
import { createServer, createConnection } from 'node:net'
import { spawn, execFile } from 'node:child_process'
import { promisify, parseArgs } from 'node:util'
import { mkdirSync, existsSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { root, pages, pageFor, serve, readHere, fixtures, stockCard } from './see-app.mjs'
import { createAgentBrowserDriver, parseAgentBrowserRefs } from './verify/ui-verify/agent-browser-driver.ts'
import { runSmoke } from './verify/ui-verify/smoke.ts'
import { inspectPage, clean, target } from './see-read.mjs'

const usage = 'see open|walk <page> [--phone] [--dark] [--as owner|staff] [--lang en|vi] [--here [--item id]] | see | pages | click <name|@ref> | type <name|@ref> <text> | press <key> | back | shot [file] | close'
const dir = join(homedir(), '.cache', 'agency-see'), socket = join(dir, createHash('sha256').update(root).digest('hex').slice(0, 16) + '.sock')
const self = fileURLToPath(import.meta.url)
const session = 'see-' + randomUUID(), bin = join(root, 'node_modules/.bin/agent-browser')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const env = { ...process.env, AGENT_BROWSER_IDLE_TIMEOUT_MS: '240000' }
if (!env.AGENT_BROWSER_EXECUTABLE_PATH && existsSync(chrome)) env.AGENT_BROWSER_EXECUTABLE_PATH = chrome
const browser = createAgentBrowserDriver({ session, bin, env })
async function run(args, input) {
  const command = promisify(execFile)(bin, ['--session', session, ...args], { env, timeout: 60000, maxBuffer: 8 << 20 })
  command.child.stdin.on('error', () => {}).end(input)
  return (await command).stdout.trim()
}

// Recent browser releases put state before the ref inside brackets.
const snapshot = async () => (await browser.snapshotInteractive()).replace(/\[[^\]\n]*?ref=(e\d+)\]/g, '[ref=$1]')
let server, current
async function open(args, local) {
  const { values: flags, positionals } = parseArgs({ args: args.slice(1), allowPositionals: true,
    options: { item: { type: 'string' }, phone: { type: 'boolean' }, dark: { type: 'boolean' }, here: { type: 'boolean' }, as: { type: 'string' }, lang: { type: 'string' } } })
  const walk = args[0] === 'walk', lang = flags.lang || 'en', role = flags.as || 'owner'
  if (positionals.length !== 1 || !['owner', 'staff'].includes(role) || !['en', 'vi'].includes(lang)) throw Error(usage)
  if (flags.here && (walk || flags.as)) throw Error('--here is read only and uses the signed-in role.')
  const { id, file } = pageFor(positionals[0], walk)
  const rows = file ? fixtures((await import(root + file)).walk) : {}
  const held = flags.here ? await readHere(local) : undefined
  const card = stockCard(id, held, flags.item)
  const viewport = flags.phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  // No Back navigation between a signed-in snapshot and a writable sample.
  if (current?.here || flags.here) await browser.close()
  current = undefined
  server ??= await serve()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/see.html?open=' + randomUUID() + '#/' + id + card
  await browser.goto(url)
  await browser.setViewport(viewport.width, viewport.height)
  await run(['wait', '--fn', 'typeof window.startSee === "function"'])
  const data = { id, rows, held, lang, staff: role === 'staff', mode: flags.dark ? 'dark' : 'light' }
  await run(['eval', '--stdin'], 'window.startSee(' + JSON.stringify(data) + ')')
  await run(['wait', '--fn', 'document.querySelector("#root button") !== null && !document.querySelector("[data-outline]")'])
  current = { url, viewport, here: flags.here }
  return [id, flags.here ? 'read only' : 'sample ' + role, viewport.width + 'px', ...Object.keys(rows).map(k => k + ' ×' + rows[k].length)].join(' · ')
}

async function act(args, local) {
  const [cmd = 'read', name, value] = args
  let heading = ''
  if (cmd === 'open' || cmd === 'walk') heading = await open(args, local)
  else {
    if (!current) throw Error('Open a page first. ' + usage)
    if (current.here && !['read', 'shot'].includes(cmd)) throw Error('--here is read only.')
    if (cmd === 'click' || cmd === 'type') {
      if (!name || (cmd === 'type' && value === undefined)) throw Error(usage)
      const ref = /^@e\d+$/.test(name) ? name : target(parseAgentBrowserRefs(await snapshot()), name, cmd)
      if (cmd === 'click') await browser.clickRef(ref)
      else await run(['fill', ref, value])
    } else if (cmd === 'press' && name) await run(['press', name])
    else if (cmd === 'back') await run(['back'])
    else if (cmd !== 'read' && cmd !== 'shot') throw Error(usage)
  }
  await delay(350)
  await run(['wait', '--fn', '!document.querySelector("[data-outline]")'])
  const detail = await browser.evalJs('(' + inspectPage.toString() + ')(' + (current.viewport.width < 500) + ')')
  const { words, issues, sensitive } = JSON.parse(detail)
  const report = await runSmoke({ url: current.url, viewports: [current.viewport], maxClicks: 0,
    driver: { ...browser, goto: async () => {}, setViewport: undefined } })
  if (cmd === 'shot') {
    if (sensitive) throw Error('Picture skipped because the page may contain a private link or key.')
    heading = resolve(root, name || 'see.png')
    await browser.screenshot(heading)
  }
  const refs = parseAgentBrowserRefs(await snapshot())
  const lines = refs.filter(r => r.role !== 'generic').map(r => r.ref + ' ' + r.role + ' ' + r.name.slice(0, 68))
  const findings = report.findings.map(f => f.code + ' ' + f.detail.slice(0, 140))
  const failed = cmd === 'walk' && !report.ok
  return { failed, text: clean([heading, words, ...(lines.length > 36 ? [...lines.slice(0, 25), '+' + (lines.length - 36) + ' more (use names)', ...lines.slice(-11)] : lines),
    ...issues, ...findings.slice(0, 6), failed && 'walk failed at page checks'].filter(Boolean).join('\n')) }
}

async function worker() {
  let timer, chain = Promise.resolve()
  const finish = async () => {
    clearTimeout(timer)
    listener.close()
    await Promise.allSettled([browser.close(), server?.close()])
    process.exit()
  }
  const idle = () => { timer = setTimeout(finish, 180000) }
  const listener = createServer({ allowHalfOpen: true }, client => {
    let buf = ''
    client.setEncoding('utf8').on('error', () => {}).on('data', data => { buf += data }).on('end', () => {
      chain = chain.then(async () => {
        clearTimeout(timer)
        try {
          const { args, local } = JSON.parse(buf)
          if (args[0] === 'close') { client.end('{"text":"Closed"}'); return finish() }
          client.end(JSON.stringify(await act(args, local)))
        } catch (error) {
          const safe = error.message.startsWith('Command failed') || error.message.includes('agent-browser')
          const reason = error.message.includes('is covered by') ? 'Control covered by another element' : 'Check Chrome, page readiness and the selected ref'
          client.end(JSON.stringify({ failed: true, text: safe ? 'Browser step failed: ' + reason : clean(error.message) }))
        }
        idle()
      })
    })
  })
  listener.listen(socket, () => { idle(); process.send('ready'); process.disconnect() })
  process.on('SIGTERM', finish)
}

async function send(args) {
  const local = { SEE_COOKIE_FILE: process.env.SEE_COOKIE_FILE, SEE_PORT: process.env.SEE_PORT }
  return new Promise((done, fail) => {
    let result = ''
    const client = createConnection(socket, () => client.end(JSON.stringify({ args, local })))
    client.setEncoding('utf8').on('data', part => { result += part }).on('error', fail).on('end', () => { try { done(JSON.parse(result)) } catch { fail(Error('The session closed. Open a page again.')) } })
  })
}
async function main(args) {
  if (args[0] === 'pages') return { text: pages().map(p => [p.id, p.en, p.vi].join(' · ')).join('\n') }
  if (args[0] === '--help') return { text: usage }
  if (args[0] === 'before-after') throw Error('before-after is reserved for the picture comparison tool.')
  try { return await send(args) } catch (e) {
    if (!['ECONNREFUSED', 'ENOENT'].includes(e.code)) throw e
    if (args[0] === 'close') return { text: 'Closed' }
    if (!['open', 'walk'].includes(args[0])) throw Error(usage)
    mkdirSync(dir, { mode: 0o700, recursive: true })
    if (e.code === 'ECONNREFUSED') rmSync(socket, { force: true })
    await new Promise((done, fail) => {
      const child = spawn(process.execPath, [self], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
      child.once('message', done).once('error', fail).once('exit', () => fail(Error('Could not start see.')))
      child.unref()
    })
    return send(args)
  }
}
if (process.send) await worker()
else {
  try {
    const result = await main(process.argv.slice(2))
    console.log(result.text)
    if (result.failed) process.exitCode = 1
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
