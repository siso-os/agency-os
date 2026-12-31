// origin: siso build. Who is asking, said by this workspace to an app behind it: a few words and a seal over them, good for one minute. Stands
// by itself on what every browser and server has, so the other app can take this one file and call `passOf`.
export interface Who { id: string; name: string; access: string; /** By which the other app finds them in its own list. */ email?: string; /** The names of their roles here. */ roles?: string[] }
const GOOD_FOR = 60_000
const bytes = (words: string) => new TextEncoder().encode(words)
const said = (all: Uint8Array) => btoa(String.fromCharCode(...all)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const heard = (words: string) => Uint8Array.from(atob(words.replaceAll('-', '+').replaceAll('_', '/')), (one) => one.charCodeAt(0))
const seal = (key: string, use: 'sign' | 'verify') => crypto.subtle.importKey('raw', bytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, [use])

export async function passFor(who: Who, key: string, now = Date.now()): Promise<string> {
  const words = said(bytes(JSON.stringify({ ...who, until: now + GOOD_FOR })))
  return `${words}.${said(new Uint8Array(await crypto.subtle.sign('HMAC', await seal(key, 'sign'), bytes(words))))}`
}
/** Who it is, or nobody: a pass that is not ours, was changed on the way, or is too old. */
export async function passOf(pass: string | null | undefined, key: string, now = Date.now()): Promise<Who | null> {
  try {
    const [words = '', mark = ''] = (pass ?? '').split('.')
    if (!words || !(await crypto.subtle.verify('HMAC', await seal(key, 'verify'), heard(mark), bytes(words)))) return null
    const { id, name, access, email, roles, until } = JSON.parse(new TextDecoder().decode(heard(words))) as Who & { until: number }
    return until > now ? { id, name, access, ...(email ? { email } : {}), ...(roles ? { roles } : {}) } : null
  } catch { return null }
}
