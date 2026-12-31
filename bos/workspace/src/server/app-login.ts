// The app owns verification, throttling and permissions. A login needs both a
// session cookie and an authenticated identity. Never copy a role from the reply.
export interface AppLogin {
  signIn: string
  current: string
  cookie: string
  signOut?: string
  device?: string
  owner?: string
  second?: { path: string; cookie: string; field: string }
  /** What the sign-in calls the name in its JSON, when not `username`: `'email'`. */
  field?: string
  /** Where the current-account reply says who is in, when not `username`; dots go inside: `'data.user.email'`. */
  who?: string
}
export interface Account { username: string; cookie: string; confirmed: number; expires?: number }
/** Who somebody is, as an app that shows our pages inside its own says it of its own staff (`../base/holder.ts`), signed with the key both have. What
 *  a job opens is decided here: `jobs` are names of roles of this house, the first is what they are called, and one it does not have opens nothing. */
export interface Vouched { name: string; email: string; jobs: string[]; owner: boolean }
export interface Ticket extends Account {
  is?: Vouched
  cookies: string[]
  check(quick?: boolean): Promise<boolean | undefined>
  leave(): void
}
const firstPair = (line: string) => line.split(';')[0]!
const deviceName = 'bosAppDevice'
export const GRACE = 15 * 60_000

export function appLogin(home: URL, config: AppLogin) {
  const endpoint = (path: string) => {
    const url = new URL(path, home)
    if (url.origin !== home.origin || (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
      throw new Error('App login requires same-origin HTTPS or loopback')
    return url
  }
  const login = endpoint(config.signIn), current = endpoint(config.current), second = config.second
  const verify = second && endpoint(second.path)
  const names = [config.cookie, ...(second ? [second.cookie] : []), ...(config.device ? [config.device] : [])]
  if (!names.every(name => /^[\w-]+$/.test(name)) || new Set(names).size !== names.length)
    throw new Error('Invalid app login cookies')
  const field = config.field ?? 'username', who = (config.who ?? 'username').split('.')
  if (!field || field === 'password' || who.some(key => !key)) throw new Error('Invalid app login fields')
  type Check = (name: string, device?: string) => Promise<{ current: () => boolean; trusted: boolean }>
  let check: Check | undefined
  const pending = new Map<string, { name: string; cookie: string; current: () => boolean }>()
  const logout = config.signOut && endpoint(config.signOut)
  const identity = async (cookie: string, quick = false) => {
    try {
      const res = await fetch(current, { headers: { cookie, 'x-session-check': 'passive' }, redirect: 'error', signal: AbortSignal.timeout(quick ? 250 : 5000) })
      if (res.status === 401 || res.status === 403) return null
      if (!res.ok) return undefined
      const username = who.reduce<unknown>(
        (at, key) => (at && typeof at === 'object' && Object.hasOwn(at, key) ? (at as Record<string, unknown>)[key] : undefined),
        await res.json(),
      )
      if (typeof username !== 'string' || !username.trim() || username.length > 200) return undefined
      return { username, cookie }
    } catch { return undefined }
  }
  function restore(account: Account, cookies: string[] = []): Ticket {
    return {
      ...account, cookies,
      async check(quick) {
        const before = this.cookie, result = await identity(before, quick)
        if (before !== this.cookie || result === undefined) return undefined
        if (!result || result.username !== this.username) return false
        this.confirmed = Date.now()
        return true
      },
      leave() {
        if (!logout) return
        const until = this.expires ?? this.confirmed + 7 * 86400_000
        const attempt = async (delay: number) => {
          try {
            const response = await fetch(logout, { method: 'POST', headers: { cookie: this.cookie, origin: home.origin }, redirect: 'manual', signal: AbortSignal.timeout(3000) })
            await response.body?.cancel()
            if (response.status < 500) return
          } catch { /* A deploy can interrupt sign-out. Keep retries in memory only. */ }
          if (Date.now() + delay < until) setTimeout(() => void attempt(Math.min(30000, delay * 2)), delay).unref()
        }
        void attempt(1000)
      },
    }
  }
  async function enter(username: string, password: string, code = '', challenge = '', from = '', request?: Request): Promise<Ticket | number | { challenge: string }> {
    try {
      const waiting = code && second && verify ? pending.get(challenge) : undefined
      if (code && (!waiting || waiting.name !== username)) return 401
      const headers = new Headers({ 'content-type': 'application/json', origin: home.origin })
      if (from && !/[,\s]/.test(from)) headers.set('x-forwarded-for', from)
      const device = request?.headers.get('cookie')?.split(/;\s*/).find(pair => pair.startsWith(deviceName + '='))
      const proof = await check?.(username, device)
      const current = waiting?.current ?? proof?.current ?? (() => true)
      if (!current()) { pending.delete(challenge); return 401 }
      if (waiting) headers.set('cookie', waiting.cookie)
      else if (config.device && device && (!proof || proof.trusted)) headers.set('cookie', config.device + device.slice(deviceName.length))
      const res = await fetch(waiting ? verify! : login, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers, body: JSON.stringify(waiting ? { [second!.field]: code } : { [field]: username, password }) })
      await res.body?.cancel()
      if (!res.ok) return res.status >= 500 ? 503 : res.status === 429 ? 429 : 401
      const pairs = res.headers.getSetCookie().map(line => line.split(';')[0]!)
      const read = (key: string) => pairs.find(pair => pair.startsWith(key + '=') && pair.length > key.length + 1)
      const cookie = read(config.cookie)
      if (!cookie) {
        const next = second && read(second.cookie)
        if (!next || waiting || !current()) return 401
        const id = crypto.randomUUID()
        pending.set(id, { name: username, cookie: next, current })
        setTimeout(() => pending.delete(id), 300_000).unref()
        return { challenge: id }
      }
      if (waiting) pending.delete(challenge)
      const account = await identity(cookie)
      const sessionLine = res.headers.getSetCookie().find(line => line.startsWith(config.cookie + '='))!
      const age = /;\s*max-age=(\d+)/i.exec(sessionLine)?.[1]
      const expires = age ? Date.now() + Number(age) * 1000 : undefined
      if (!account || !current()) {
        restore({ username, cookie, confirmed: Date.now(), expires }).leave()
        return account === undefined ? 503 : 401
      }
      const cookies = res.headers.getSetCookie().flatMap(line => {
        const pair = firstPair(line)
        if (pair.startsWith(config.cookie + '=') || pair.startsWith(second?.cookie + '=')) return []
        if (config.device && pair.startsWith(config.device + '=')) {
          const flags = line.split(';').slice(1).filter(flag => !/^\s*(domain|path)=/i.test(flag))
          if (request?.url.startsWith('https:') && !flags.some(flag => flag.trim().toLowerCase() === 'secure')) flags.push('Secure')
          return [[deviceName + pair.slice(config.device.length), ...flags, 'Path=/api/door/word'].join(';')]
        }
        return [line]
      })
      return restore({ ...account, confirmed: Date.now(), expires }, cookies)
    } catch { return 503 }
  }
  return Object.assign(enter, { config, restore, guard(verify: Check) { check = verify; pending.clear() } })
}
