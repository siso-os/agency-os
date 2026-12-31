// origin: siso build
// HTTP reachability probes that distinguish healthy, down, blocked/ambiguous, and network-unreachable outcomes.

export interface Thing {
  id: string
  /** Bilingual display labels: [English, Vietnamese]. */
  name: [string, string]
  /** HTTPS endpoint to probe when not a push heartbeat. */
  address?: string
  /** Optional substring expected in the response body to reject parked or error pages. */
  says?: string
  /** True when the monitored host pushes heartbeats instead of being polled. */
  calls?: boolean
  /** True to hide this entry from public status pages and JSON feeds. */
  inside?: boolean
}

export type Get = (address: string, init: RequestInit) => Promise<Response>

const PROBE_TIMEOUT_MS = 12_000
const MAX_BODY_BYTES = 200_000
const BLOCKED_STATUSES = new Set([401, 403, 407, 429, 451])

async function cancelQuietly(res: Response): Promise<void> {
  try {
    await res.body?.cancel()
  } catch {
    // Ignore stream cancellation errors.
  }
}

async function readBoundedText(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let collected = ''
  let bytesRead = 0
  try {
    while (bytesRead < MAX_BODY_BYTES) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytesRead += chunk.value.byteLength
      collected += decoder.decode(chunk.value, { stream: true })
    }
    collected += decoder.decode()
  } finally {
    try {
      await reader.cancel()
    } catch {
      // Stream already closed.
    }
  }
  return collected
}

/**
 * Probe a single endpoint:
 * - `true`: HTTP 2xx (and contains expected `says` text if configured)
 * - `false`: reachable but unhealthy (non-2xx or missing expected body marker)
 * - `null`: access denied / rate-limited / anti-bot challenge (indeterminate)
 * - `'nothing'`: transport failure or timeout
 */
export async function lookAt(
  target: Pick<Thing, 'address' | 'says'>,
  get: Get,
): Promise<boolean | null | 'nothing'> {
  if (!target.address) return null
  try {
    const res = await get(target.address, {
      headers: {
        'user-agent': 'watcher',
        'cache-control': 'no-cache',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    })

    if (BLOCKED_STATUSES.has(res.status) || res.headers.get('cf-mitigated') !== null) {
      void cancelQuietly(res)
      return null
    }
    if (!res.ok) {
      void cancelQuietly(res)
      return false
    }
    if (target.says) {
      const body = await readBoundedText(res)
      return body.includes(target.says)
    }
    void cancelQuietly(res)
    return true
  } catch {
    return 'nothing'
  }
}

/**
 * Probe all pollable targets in parallel. If any target hits a transport failure, verify connectivity
 * against a reliable canary URL; if the canary also fails, mark transport failures indeterminate (`null`).
 */
export async function lookAtAll(
  things: readonly Thing[],
  get: Get,
  always: string,
): Promise<Map<string, boolean | null>> {
  const pollable = things.filter((item) => Boolean(item.address) && !item.calls)
  const rawOutcomes = await Promise.all(pollable.map((item) => lookAt(item, get)))

  let workerOffline = false
  if (rawOutcomes.includes('nothing')) {
    const canary = await lookAt({ address: always }, get)
    workerOffline = canary === 'nothing'
  }

  const results = new Map<string, boolean | null>()
  for (let i = 0; i < pollable.length; i += 1) {
    const item = pollable[i]!
    const verdict = rawOutcomes[i]!
    results.set(item.id, verdict === 'nothing' ? (workerOffline ? null : false) : verdict)
  }
  return results
}
