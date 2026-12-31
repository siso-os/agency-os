// The private IPC endpoint and a fresh pairing key are both required. No TCP listener.
// The only browser program this host can launch is the synthetic fixture shipped beside it.
import { fork } from 'node:child_process'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

export function bind(port, key, house) {
  const seen = new Set()
  return (source, packet) => {
    if (source !== port || packet?.house !== house || typeof packet.id !== 'string' || seen.has(packet.id)) return false
    if (!(packet.key instanceof Uint8Array) || packet.key.length !== key.length || !timingSafeEqual(packet.key, key)) return false
    seen.add(packet.id)
    return true
  }
}

export function pairedRunner(house, fixtures) {
  if (!house || !fixtures.length || fixtures.some(f => !/^[\w.-]+@papermoon\.example$/.test(f.mailbox))) throw Error('Only Paper Moon fixtures are supported')
  const key = randomBytes(32)
  const child = fork(new URL('./program.mjs', import.meta.url), [], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, CHROMIUM:process.env.CHROMIUM },
    execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced',
  })
  const pending = new Map()
  let paired = false
  function stop() {
    paired = false
    for (const { reject } of pending.values()) reject(Error('Browser offline'))
    pending.clear()
  }
  child.on('disconnect', stop)
  child.on('error', stop)
  child.on('message', packet => {
    const task = pending.get(packet.id)
    if (!task) return
    pending.delete(packet.id)
    if (packet.ok) task.resolve(packet.value)
    else task.reject(Error('Session unavailable'))
  })
  function send(action, data) {
    if (!child.connected) return Promise.reject(Error('Browser offline'))
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      child.send({ action, house, key, id, data }, error => {
        if (error && pending.delete(id)) reject(Error('Browser offline'))
      })
    })
  }
  const connected = send('pair', fixtures).then(() => { paired = true })
  return {
    connected,
    ready: () => paired && child.connected,
    start: (start, password) => send('start', { start, password }),
    frame: nonce => send('frame', { nonce }),
    stop: nonce => send('stop', { nonce }),
    async close() {
      if (child.connected) {
        try { await send('shutdown', {}) } finally { if (child.connected) child.disconnect() }
      }
      key.fill(0)
      stop()
    },
  }
}
