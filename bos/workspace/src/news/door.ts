// origin: siso build. The door of our letters: "/n". Somebody leaves their address, and nothing comes before they press the button in the first mail. A page that a link leads
// to changes nothing by being opened, since a mail program opens every link to look at it: only a press does. Of a press inside a letter we keep that there was one, never whose.
import type { Box } from '../base/box.ts'
import { newId, type Lang } from '../base/model.ts'
import { EMAIL } from '../booking/book.ts'
import { zoneOf } from '../calendar/times.ts'
import { isMachine } from '../came/route.ts'
import { isOn } from '../own/block.ts'
import { fileIn } from '../outside/web-sheet.ts'
import { houseAt } from '../server/outside.ts'
import type { Send } from '../server/send.ts'
import { mainShop, MAIN } from '../shop/shops.ts'
import type { Keep } from '../server/sql.ts'
import { slowed } from '../wires/web.ts'
import { openKeys } from './keys.ts'
import type { Newsletter, Reader } from './kinds.ts'
import { hrefOf, LANGS, NEWS, readerOf, reads } from './letters.ts'
import { yesMail } from './mail.ts'
import { linksAt } from './round.ts'
import { askOut, askYes, front, gone, isIn, isOut, letterPage, looksIn, tooOld, type NewsSite } from './site.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, GATHER = 10_000
/** So many who never pressed the button in the first mail are kept: a machine that signs up strangers fills no more than this. */
const WAITING = 2_000
type Way = { letter: string; half: 0 | 1; sign: string; to: string }

export function openNewsDoor({ box, keep, inTurn, body, ours, send, soon, fonts = '', address }: {
  box: Box; keep: Pick<Keep, 'file' | 'secrets'>; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array | null>; /** Does it come from a page of ours? */ ours: (request: Request) => boolean
  send: Pick<Send, 'add' | 'rules'>; /** Something waits to be sent. */ soon: () => void; fonts?: string; address?: string | undefined
}) {
  const keys = openKeys(keep.secrets), base = address?.replace(/\/$/, ''), asking = slowed(8, HOUR), opening = slowed(120, MINUTE); let wait: Way[] = [], timer: ReturnType<typeof setTimeout> | undefined
  const mails = async () => !!base && (await send.rules()).on.email === true
  /** What was pressed since the last time, counted once for each person and letter. */
  const write = () => inTurn(async () => {
    if (timer) clearTimeout(timer); timer = undefined; if (!wait.length) return
    const all = wait; wait = []
    for (const id of new Set(all.map((one) => one.letter))) {
      const at = `news/${id}/pressed`, had = new Set(JSON.parse((await keep.secrets.get(at)) ?? '[]') as string[]), one = box.one('newsletter', id); if (!one) continue
      const people: [number, number] = [...(one.came?.people ?? [0, 0])], links = new Map((one.came?.links ?? []).map((link) => [link.to, link.n]))
      for (const { half, sign, to } of all.filter((each) => each.letter === id)) { const mine = `${sign} ${to}`; if (!had.has(sign)) { had.add(sign); people[half] += 1 } if (!had.has(mine)) { had.add(mine); links.set(to, (links.get(to) ?? 0) + 1) } }
      await keep.secrets.put(at, JSON.stringify([...had])); box.quietly(() => { box.patch('newsletter', id, { came: { ...one.came, people, links: [...links].map(([to, n]) => ({ to, n })).sort((a, z) => z.n - a.n) } }) })
    }
    await box.settled()
  }).catch((error) => console.error(error))

  /** Somebody wants our letters: they are written down, and one mail goes to ask whether it was them. */
  async function join({ mail, name, lang, how }: { mail: string; name?: string | undefined; lang: Lang; how: Reader['how'] }): Promise<boolean> {
    const email = mail.trim().toLowerCase(), now = Date.now(); if (!EMAIL.test(email) || !(await mails())) return false
    const id = await inTurn(async () => {
      const had = readerOf(box, email); if (had) return had.id
      if (box.all('reader').filter((one) => !one.yes && !one.left).length >= WAITING) return
      const made = newId(); box.quietly(() => { box.put('reader', { id: made, email, ...(name?.trim() ? { name: name.trim().slice(0, 80) } : {}), lang, how, by: '', at: now }) }); await box.settled(); return made
    })
    const one = box.one('reader', id); if (!one) return false; if (reads(one)) return true
    // Two tries within the hour are one mail.
    const said = await send.add({ once: `news.yes.${one.id}.${Math.floor(now / HOUR)}`, way: 'email', to: email, ...yesMail(box.one('house', 'house')!, lang, `${base}${hrefOf(box.one('house', 'house')!, lang)}yes/${await (await keys).keyOf('yes', one.id)}`), kind: 'join', about: one.id, by: '', alone: false, until: now + DAY }, now)
    if ('id' in said) soon(); return 'id' in said || said.not === 'twice'
  }

  return {
    write, join, stop: async () => { if (timer) await write() },
    async open(request: Request, from: string): Promise<Response> {
      const url = new URL(request.url), house = box.one('house', 'house')!, [first = '', ...rest] = url.pathname.slice(NEWS.length).split('/').filter(Boolean), spoken = LANGS.find((one) => one === first), lang = spoken ?? house.lang, [what = '', ...more] = spoken ? rest : [first, ...rest]
      if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST' } })
      const bare = (answered: Response) => (request.method === 'HEAD' ? new Response(null, answered) : answered), onto = (to: string, status = 302) => new Response(null, { status, headers: { location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } })
      const site: NewsSite = { here: box, house, lang, fonts, address, zone: zoneOf(box), open: !house.news?.shut && (await mails()), ...(isOn(house, 'shop') && mainShop(box)?.on ? { shop: `${MAIN}/` } : {}) }

      // Whoever wants to leave always can, also when the page is turned off.
      if (what === 'out' && more.length === 1) {
        const id = await (await keys).whose('out', more[0]!), one = box.one('reader', id); if (!id) return bare(tooOld(site))
        if (!one) return bare(isOut(site, '…'))
        const here = `${hrefOf(house, lang)}out/${more[0]!}`, mine = { ...site, lang }
        if (request.method !== 'POST') return bare(one.left ? isOut(mine, one.email, here) : askOut(mine, one.email, here))
        const raw = await body(request, 2_000), again = new URLSearchParams(new TextDecoder().decode(raw ?? new Uint8Array())).get('again') === '1', of = url.searchParams.get('of')
        await inTurn(async () => { box.quietly(() => { if (again) box.patch('reader', id, { left: undefined, yes: one.yes ?? Date.now() }); else if (!one.left) { box.patch('reader', id, { left: Date.now() }); const letter = box.one('newsletter', of); if (letter?.out) box.patch('newsletter', letter.id, { came: { people: [0, 0], links: [], ...letter.came, left: (letter.came?.left ?? 0) + 1 } }) } }); await box.settled() })
        return again ? isIn(mine, one.email) : isOut(mine, one.email, here)
      }
      if (!isOn(house, 'news')) return bare(gone({ ...site, open: false, here: { all: () => [], one: () => undefined } as unknown as NewsSite['here'] }))
      if (what === 'yes' && more.length === 1) {
        const id = await (await keys).whose('yes', more[0]!), one = box.one('reader', id); if (!one) return bare(tooOld(site))
        if (request.method !== 'POST') return bare(reads(one) ? isIn(site, one.email) : askYes(site, one.email, `${hrefOf(house, lang)}yes/${more[0]!}`))
        if (!ours(request)) return new Response(null, { status: 403 })
        if (!reads(one)) await inTurn(async () => { box.quietly(() => box.patch('reader', one.id, { yes: Date.now(), left: undefined })); await box.settled() })
        return isIn(site, one.email)
      }
      if (what === 'go' && more.length === 2) {
        const to = (await linksAt(keep.secrets, more[0]!))[Number(more[1])]; if (!to) return bare(tooOld(site))
        const sign = url.searchParams.get('k') ?? '', half = await (await keys).signs(more[0]!, sign), one = box.one('newsletter', more[0]!)
        if (one && half !== undefined && request.method === 'GET' && !isMachine(request.headers.get('user-agent')) && !opening(houseAt(from))) { wait.push({ letter: one.id, half, sign, to }); timer ??= setTimeout(() => void write(), GATHER) }
        return onto(marked(to, one, base))
      }
      if (what === 'f' && more.length === 2) { const one = box.all('newsletter').find((each) => each.slug === more[0]), file = one && (await fileIn(box, keep, Object.values(one.docs), more[1]!)); return file ? bare(file) : new Response(null, { status: 404 }) }

      if (request.method === 'POST') {
        if (!ours(request)) return new Response(null, { status: 403 })
        if (what || more.length || !site.open) return gone(site)
        const raw = await body(request, 4_000); if (!raw) return new Response(null, { status: 413 })
        const sent = new URLSearchParams(new TextDecoder().decode(raw)), typed = { mail: (sent.get('mail') ?? '').trim().slice(0, 254), name: (sent.get('name') ?? '').trim().slice(0, 80) }
        if (sent.get('website')) return looksIn(site, typed.mail)
        if (!EMAIL.test(typed.mail)) return front({ ...site, typed: { ...typed, stop: 'noMail' } })
        if (asking(houseAt(from))) return front({ ...site, typed: { ...typed, stop: 'slow' } })
        return (await join({ ...typed, lang, how: 'web' })) ? looksIn(site, typed.mail) : front({ ...site, typed: { ...typed, stop: 'failed' } })
      }
      if (spoken === house.lang) return onto(`${hrefOf(house, lang, what)}${url.search}`)
      if (more.length) return bare(gone(site))
      if (!what) return bare(front(site))
      const one = box.all('newsletter').find((each) => each.slug === what && each.out); return bare(one ? letterPage(site, one) : gone(site))
    },
  }
}
/** A way to a page of ours says which letter it came from, so that what is bought there is known to have come from it. */
export function marked(to: string, one: Pick<Newsletter, 'slug'> | undefined, base: string | undefined): string {
  const url = new URL(to); if (!one || !base || url.origin !== new URL(base).origin || url.searchParams.has('utm_source')) return to
  url.searchParams.set('utm_source', 'newsletter'); url.searchParams.set('utm_medium', 'email'); url.searchParams.set('utm_campaign', one.slug); return url.toString()
}
