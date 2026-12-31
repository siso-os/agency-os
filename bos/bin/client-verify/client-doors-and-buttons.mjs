#!/usr/bin/env node
// One throwaway client, one browser. Never accept a target URL, credentials or a data directory.
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_ROOT, buildInItsOwnProcess } from '../prove-screens.mjs'
import { broken, held, judged } from '../verify/app-checks/verdict.ts'
import { hasStackTrace, verifyRoutes } from './route-contracts.ts'
import { openChrome } from '../verify/ui-verify/chrome.ts'
import { PRESS_FLAGS, TIME_LIMITS, within } from '../verify/ui-verify/press/clock.ts'
import { PressPage } from '../verify/ui-verify/press/page.ts'
import { blockReason } from '../verify/ui-verify/press/safety.ts'

// Vite resolves the same import.meta.glob block registrations as the real server.
// Middleware mode keeps Vite off the network. Only the workspace listens.
async function withClient(dist, run) {
  const [{ createServer: vite }, { default: blocks }] = await Promise.all([import('vite'), import('../../vite.mjs')])
  const loader = await vite({
    root: APP_ROOT, configFile: false, envDir: false, publicDir: false, plugins: [blocks({ icons: 'first' })],
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  })
  const src = existsSync(join(APP_ROOT, 'bos/workspace/src')) ? '/bos/workspace/src' : '/src'
  const load = name => loader.ssrLoadModule(`${src}/${name}.ts`)
  const data = mkdtempSync(join(tmpdir(), 'client-check-'))
  let os, server
  try {
    const { answering, onNode, pages, policyFor } = await load('server/start')
    const { serve } = await load('server/server'), { sqliteKeep } = await load('server/keep'), { bare } = await load('bare')
    const first = () => {
      const rows = bare({ name: 'Trial', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
      rows.person.push({ id: 'member', name: 'Member', access: 'member', team: '', role: '', email: '' })
      rows.room.push({ ...rows.room[0], id: 'planning', name: 'Planning', closed: true })
      return rows
    }
    os = await serve({ keep: sqliteKeep(data), first })
    server = createServer(onNode(answering(os, {}, pages(dist))))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    return await run({ origin: `http://127.0.0.1:${server.address().port}`, os, policy: policyFor() })
  } finally {
    server?.close()
    server?.closeAllConnections()
    try { await os?.close() } finally {
      await loader.close()
      rmSync(data, { recursive: true, force: true })
    }
  }
}

const privatePages = ['/api/boot', '/api/all', '/api/byhand']
export function checkDoors({ origin, os, policy }) {
  return judged('client-doors', async () => {
    const headers = {
      'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
      'cross-origin-opener-policy': 'same-origin', 'content-security-policy': policy,
    }
    const report = await verifyRoutes(origin, [
      ...['/', '/health'].map(path => ({ path, status: 200, headers })),
      ...privatePages.map(path => ({ path, status: 401, headers })),
    ])
    if (report.failures.length) return broken(report.failures.join(' | '))

    const failures = []
    async function json(path, expected, cookie, body) {
      const method = body === undefined ? 'GET' : 'POST'
      const response = await fetch(origin + path, {
        redirect: 'manual', signal: AbortSignal.timeout(5000), method, body,
        headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      })
      const text = await response.text()
      if (response.status !== expected) failures.push(`${method} ${path}: expected ${expected}, received ${response.status}`)
      if (hasStackTrace(text)) failures.push(`${method} ${path}: error trace in response`)
      const label = `${method} ${path}`
      for (const [key, value] of Object.entries(headers)) {
        if (response.headers.get(key) !== value) failures.push(`${label}: missing or incorrect ${key}`)
      }
      let value
      try { value = JSON.parse(text) } catch { throw new Error(`${label}: invalid JSON (HTTP ${response.status})`) }
      if (!response.headers.get('content-type')?.startsWith('application/json')) failures.push(`${label}: expected JSON`)
      return { value, cookie: response.headers.get('set-cookie')?.split(';')[0] }
    }
    await json('/api/changes', 401, undefined, '{}')
    for (const role of ['owner', 'member']) {
      const link = (await os.link(role)).split('/').at(-1)
      const { cookie } = await json('/api/door', 200, undefined, JSON.stringify({ link }))
      if (!cookie) return broken(`no sign-in for ${role}`)
      const { value: boot } = await json('/api/boot', 200, cookie)
      if (boot.shell?.who !== role || boot.permissions?.access !== role) failures.push(`wrong workspace for ${role}`)
      const { value: all } = await json('/api/all', 200, cookie)
      // Both seats see the open room. Only its participant sees Planning.
      const rooms = all.held?.room?.map(room => room.id).sort().join(',')
      if (!all.held?.house?.length || rooms !== (role === 'owner' ? 'everyone,planning' : 'everyone')) failures.push(`wrong room list for ${role}`)
      await json('/api/byhand', role === 'owner' ? 200 : 403, cookie)
      for (const body of ['{', '{"changes":false}']) await json('/api/changes', 400, cookie, body)
    }
    return failures.length ? broken(failures.join(' | ')) : held('public pages, signed-out responses, owner and member views, invalid changes')
  })
}

const views = [
  { id: 'orders', action: 'New order', destination: /#\/orders\/[^/]+$/ },
  { id: 'money', action: 'New invoice', destination: /#\/money\/[^/]+$/ },
  { id: 'customers', action: 'Add customer', destination: /#\/customers\/add$/ },
]

// Bedrock's group starts with the control, followed by its ancestors. A secondary
// control inside a primary action's container does not itself become primary.
const primary = control => control.front && /[. ]ws-do(?: |$)/.test(control.group.split('>')[1] ?? '')
function faults(shot) {
  return [
    ...shot.uncaughtErrors.map(() => 'uncaught exception'),
    ...shot.consoleErrors.map(() => 'console error'),
    ...shot.failedRequests.map(req => `request failed (${req.status ?? 'network'})`),
  ]
}

async function pressView(tab, { id, action, destination }) {
  const path = `/?page=${id}#/${id}`
  await tab.go(path)
  const controls = (await tab.found()).filter(primary)
  if (!controls.some(control => control.name === action)) return broken(`${id}: missing primary action ${action}`)
  for (const [index, control] of controls.entries()) {
    if (index) await tab.go(path)
    const before = await tab.shot()
    if (faults(before).length) return broken(`${id}: ${faults(before).join(', ')}`)
    const name = `${id}: ${control.name}`
    if (blockReason(control) || !await tab.press(control)) return broken(`${name} was not pressed`)
    const after = await tab.shot()
    if (faults(after).length) return broken(`${name}: ${faults(after).join(', ')}`)
    if (control.name === action && destination && !destination.test(after.url)) return broken(`${name} did not open its view`)
    if (after.url === before.url && after.dom.dialog.count === before.dom.dialog.count && after.sha.words === before.sha.words)
      return broken(`${name} had no effect`)
  }
  return held(`${id}: ${controls.length} pressed`)
}

export function checkButtons({ origin }, screens = views) {
  return judged('client-buttons', async () => {
    if (!screens.length) return broken('no views to press')
    const browser = await openChrome(process.env.CHROME_PATH || undefined, 30_000, PRESS_FLAGS)
    try {
      const results = []
      for (const view of screens) {
        const tab = await PressPage.open(browser, origin, { width: 1440, height: 900, mobile: false })
        try {
          const result = await within(TIME_LIMITS.pageMs, pressView(tab, view))
          if (result.status !== 'held') return result
          results.push(result.found)
        } finally { await tab.close() }
      }
      return held(results.join(', '))
    } finally { await browser.close() }
  })
}

export async function verifyClient() {
  const build = buildInItsOwnProcess()
  try {
    copyFileSync(join(build.distDir, 'prove.html'), join(build.distDir, 'index.html'))
    return await withClient(build.distDir, async client => [await checkDoors(client), await checkButtons(client)])
  } finally { build.cleanup() }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error('This check takes no arguments. It starts its own loopback server.')
  const results = await verifyClient()
  console.log(JSON.stringify(results))
  if (results.some(result => result.status !== 'held')) process.exitCode = 1
}
