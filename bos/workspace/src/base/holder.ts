// origin: siso build. Another app of the same business shows our pages inside its own, in a frame: it keeps its menu, its top bar and its sign-in,
// and here only the page is drawn. `HELD_BY` names the origins that may, and nobody else can frame a page of ours. `HELD_AS` is what its
// messages are called, and after the slash what it calls us: "desk.app.v1/agency".
// Both have to be one site for a browser (app.example.com and agency.example.com): a session in a frame of another site gets no cookie.
export interface Holder { by: string[]; protocol: string; app: string }

const exact = (one: string) => { try { const url = new URL(one); return url.origin === one && /^[\w.-]+$/.test(url.hostname) && (url.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(url.hostname)) } catch { return false } }

export function holderOf(env: (name: string) => string | undefined): Holder | undefined {
  const by = (env('HELD_BY') ?? '').split(',').map((one) => one.trim()).filter(Boolean)
  if (!by.length) return undefined
  const [, protocol, app] = /^([\w.-]{1,60})\/([\w-]{1,40})$/.exec(env('HELD_AS')?.trim() ?? '') ?? []
  if (!by.every(exact)) throw new Error('HELD_BY is a list of whole origins: https://app.example.com')
  if (!protocol || !app) throw new Error('HELD_AS is what the messages are called and what we are called there: desk.app.v1/agency')
  return { by, protocol, app }
}

/** "/people/ann?embed=desk", as the app that holds us asks for a page, is "/?embed=desk#/people/ann" here. */
export function pageAsked(asked: string): string | null {
  let url: URL
  try { url = new URL(asked, 'http://here.invalid') } catch { return null }
  if (url.origin !== 'http://here.invalid' || !/^(\/[\w.~%@:-]+)*\/?$/.test(url.pathname) || /^\/(api|assets)(\/|$)/.test(url.pathname)) return null
  const embed = url.searchParams.get('embed') || 'app', rest = new URLSearchParams(url.search)
  rest.delete('embed')
  const more = rest.toString()
  return `/?embed=${encodeURIComponent(embed)}#${url.pathname === '/' ? '/home' : url.pathname.replace(/\/$/, '')}${more ? `?${more}` : ''}`
}
