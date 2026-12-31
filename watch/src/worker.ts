// origin: siso build
// Cloudflare Worker entrypoint and Keeper Durable Object handling cron ticks, status page, and /beat/<WORD> auth.
import { lookAtAll } from './look.ts'
import { page } from './page.ts'
import { called, houseOf, round, standing, type Standing, type Store } from './round.ts'
import type { Env as AlertEnv } from './tell.ts'

interface ObjectStub {
  fetch(request: Request): Promise<Response>
}

interface WorkerEnv extends AlertEnv {
  HOUSE?: unknown
  /** Shared bearer path secret (>= 20 chars) for /beat/<WORD>. */
  WORD?: string
  KEEPER: {
    idFromName(name: string): unknown
    get(id: unknown): ObjectStub
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}

const CACHE_TTL_MS = 30_000
const MIN_SECRET_LENGTH = 20

let isolateCache: { fetchedAt: number; snapshot: Standing } | undefined

function timingSafeMatch(provided: string, expected: string): boolean {
  let diff = provided.length ^ expected.length
  for (let i = 0; i < expected.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i)
  }
  return diff === 0
}

function internalRequest(path: string, payload?: unknown): Request {
  if (payload === undefined) return new Request(`https://keeper.internal${path}`)
  return new Request(`https://keeper.internal${path}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

function resolveKeeper(env: WorkerEnv): ObjectStub {
  return env.KEEPER.get(env.KEEPER.idFromName('primary'))
}

/** Single-writer Durable Object serializing state mutations across cron rounds and heartbeats. */
export class Keeper {
  private readonly store: Store
  private readonly env: WorkerEnv
  private queue: Promise<unknown> = Promise.resolve()

  constructor(state: { storage: Store }, env: WorkerEnv) {
    this.store = state.storage
    this.env = env
  }

  private serialize<T>(work: () => Promise<T>): Promise<T> {
    const task = this.queue.then(work, work)
    this.queue = task.catch(() => {})
    return task
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const house = houseOf(this.env.HOUSE)
    const now = Date.now()

    if (url.pathname === '/round') {
      const pairs = (await request.json()) as [string, boolean | null][]
      const probeMap = new Map(pairs)
      const wrote = await this.serialize(() =>
        round(this.store, house, probeMap, this.env, fetch, now),
      )
      return Response.json({ wrote })
    }

    if (url.pathname === '/called') {
      await this.serialize(() => called(this.store, house, now))
    }

    const snapshot = await standing(this.store, house, now, {
      all: url.pathname === '/called',
      page: url.searchParams.get('page') ?? undefined,
    })
    return Response.json(snapshot)
  }
}

export default {
  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const house = houseOf(env.HOUSE)
    if (!house.things.length) return
    const probes = await lookAtAll(house.things, fetch, house.always)
    const res = await resolveKeeper(env).fetch(internalRequest('/round', [...probes]))
    if (!res.ok) throw new Error('Keeper rejected scheduled round write')
  },

  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }

    const url = new URL(request.url)
    const house = houseOf(env.HOUSE)

    if (url.pathname.startsWith('/beat/')) {
      const secret = env.WORD ?? ''
      const candidate = url.pathname.slice('/beat/'.length)
      if (secret.length < MIN_SECRET_LENGTH || !timingSafeMatch(candidate, secret)) {
        return new Response(null, { status: 404 })
      }
      const pageUrl = `${url.origin}/`
      const res = await resolveKeeper(env).fetch(
        internalRequest(`/called?page=${encodeURIComponent(pageUrl)}`),
      )
      return new Response(res.body, {
        status: res.status,
        headers: {
          ...SECURITY_HEADERS,
          'content-type': 'application/json',
          'cache-control': 'no-store',
        },
      })
    }

    if (url.pathname !== '/' && url.pathname !== '/status.json') {
      return new Response(null, { status: 404 })
    }

    const now = Date.now()
    if (!isolateCache || now - isolateCache.fetchedAt > CACHE_TTL_MS) {
      const res = await resolveKeeper(env).fetch(internalRequest('/stand'))
      const snapshot = (await res.json()) as Standing
      isolateCache = { fetchedAt: now, snapshot }
    }

    if (url.pathname === '/status.json') {
      return Response.json(isolateCache.snapshot, {
        headers: {
          ...SECURITY_HEADERS,
          'cache-control': 'public, max-age=30',
          'access-control-allow-origin': '*',
        },
      })
    }

    const requestedLang = url.searchParams.get('lang')
    const lang: 'en' | 'vi' =
      requestedLang === 'vi' || requestedLang === 'en' ? requestedLang : house.lang

    return new Response(page(now, house, isolateCache.snapshot, lang), {
      headers: {
        ...SECURITY_HEADERS,
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=30',
      },
    })
  },
}
