// A paired child. One isolated browser per active (house, login), one bound sign-in per browser.
// The synthetic page has no real URL. Browser traffic is blocked and no profile is reused.
import { chromium } from 'playwright-core'
import { randomInt } from 'node:crypto'
import { bind } from './paired.mjs'
import { readFileSync } from 'node:fs'

if (!process.channel) throw Error('Run through pairedRunner')
const port = process.channel
const html = readFileSync(new URL('./pretend.html', import.meta.url), 'utf8')
const sessions = new Map(), profiles = new Set()
let accepts, house, fixtures
function requireLive(s) {
  if (!s || s.stopped || Date.now() >= s.until) throw Error('Closed')
}
async function end(nonce) {
  const s = sessions.get(nonce)
  if (!s) return
  s.stopped = true
  clearTimeout(s.timer)
  sessions.delete(nonce)
  try { await s.browser?.close() } finally { profiles.delete(s.account) }
}
async function close() { await Promise.all(Array.from(sessions.keys(), end)) }
process.once('disconnect', () => void close())
async function start({ start, password }) {
  const { account, nonce, mailbox, until, action } = start
  const fixture = fixtures.find(f => f.account === account && f.mailbox === mailbox)
  if (!fixture || house !== start.house || profiles.has(account) || sessions.has(nonce) ||
      !['view','count-unread'].includes(action) || !Number.isSafeInteger(until) || until > Date.now() + 180000) throw Error('Unavailable')
  const s = { account, until, stopped:false, timer:setTimeout(() => void end(nonce), Math.max(1, until - Date.now())) }
  profiles.add(account)
  sessions.set(nonce, s)
  let challenge
  try {
    requireLive(s)
    s.browser = await chromium.launch({ headless:true, executablePath:process.env.CHROMIUM || '/usr/bin/chromium',
      chromiumSandbox:true, args:['--disable-background-networking','--disable-extensions','--disable-sync','--disable-gpu'] })
    if (s.stopped) { await s.browser.close(); throw Error('Cancelled') }
    const page = s.page = await s.browser.newPage({ viewport:{ width:420, height:190 }, serviceWorkers:'block' })
    await page.route('**/*', route => route.abort())
    await page.exposeFunction('signIn', value => {
      requireLive(s)
      if (value !== fixture.password || challenge) return false
      challenge = { account, nonce, mailbox, received: Date.now(), digits: String(randomInt(100000,1000000)) }
      return true
    })
    await page.exposeFunction('verifyMail', value => {
      requireLive(s)
      if (!challenge || value !== challenge.digits || Date.now() >= challenge.received + 120000) return null
      challenge = undefined
      return mailbox
    })
    await page.setContent(html)
    await page.getByLabel('Password').fill(password)
    await page.getByText('Continue').evaluate(button => button.click())
    await page.getByLabel('Mail code').waitFor()
    const delivery = challenge
    if (!delivery || delivery.nonce !== nonce || delivery.mailbox !== mailbox || delivery.account !== account) throw Error('No matching challenge')
    await page.getByLabel('Mail code').fill(delivery.digits)
    await page.getByText('Sign in').evaluate(button => button.click())
    await page.locator('strong').waitFor()
    if (await page.locator('p').textContent() !== mailbox || await page.locator('input').count()) throw Error('Wrong session')
    requireLive(s)
    if (action === 'count-unread') return { count: Number(await page.locator('strong').textContent()) }
    s.visible = true
    return { code: delivery }
  } catch {
    await end(nonce)
    throw Error('Sign-in failed')
  } finally { challenge = undefined }
}
process.on('message', async msg => {
  if (!accepts && msg.action === 'pair' && msg.key instanceof Uint8Array && msg.key.length === 32) {
    house = msg.house
    accepts = bind(port, msg.key, house)
    fixtures = msg.data
  }
  if (!accepts?.(process.channel, msg)) return
  try {
    let value
    if (msg.action === 'start') value = await start(msg.data)
    else if (msg.action === 'frame') {
      const s = sessions.get(msg.data.nonce)
      requireLive(s)
      if (!s.visible) throw Error('Unavailable')
      value = await s.page.screenshot({ type: 'png' })
      requireLive(s)
    } else if (msg.action === 'stop') await end(msg.data.nonce)
    else if (msg.action === 'shutdown') await close()
    else if (msg.action !== 'pair') throw Error('Unavailable')
    if (process.connected) process.send({ id:msg.id, ok:true, value })
  } catch { if (process.connected) process.send({ id:msg.id, ok:false }) }
})
