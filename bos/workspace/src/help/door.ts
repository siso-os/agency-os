// origin: siso build. The door of the help centre: "/h". Anybody may read what is open; what they look for in vain is kept in a few words, never who it was. Reads and
// "did this help?" are gathered for a moment and written together. What somebody writes to us lands in the inbox like any other talk.
import type { Box } from '../base/box.ts'
import { newId, type Lang } from '../base/model.ts'
import { addressOk, ask, EMAIL, theirs } from '../booking/book.ts'
import { isMachine, KEEPS_DAYS, tapped } from '../came/route.ts'
import { cameBy } from '../came/door.ts'
import { isOn } from '../own/block.ts'
import { fileIn } from '../outside/web-sheet.ts'
import { houseAt } from '../server/outside.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { mainShop, MAIN } from '../shop/shops.ts'
import type { Keep } from '../server/sql.ts'
import { slowed } from '../wires/web.ts'
import type { HelpPage } from './kinds.ts'
import { docFor, HELP, hrefOf, kept, LANGS, openPages, sameAsk } from './pages.ts'
import { answer, found, front, gone, map, shelfPage, type Note, type Site } from './site.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, GATHER = 10_000
/** So many things somebody looked for in vain are kept; the ones asked least and longest ago make room. */
const MISSES = 200
type Counted = { read: number; yes: number; no: number }

export function openHelp({ box, keep, inTurn, body, ours, fonts = '', address }: { box: Box; keep: Pick<Keep, 'file'>; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array | null>; /** Does it come from a page of ours? */ ours: (request: Request) => boolean; fonts?: string; address?: string | undefined }) {
  const wait = new Map<string, Counted>(), missed = new Map<string, { words: string; lang: Lang; n: number }>(), told = new Map<string, number>()
  const reading = slowed(40, MINUTE), looking = slowed(20, MINUTE), voting = slowed(20, HOUR), writing = slowed(6, HOUR); let timer: ReturnType<typeof setTimeout> | undefined
  const soon = () => { timer ??= setTimeout(() => void write(), GATHER) }
  const count = (id: string, what: keyof Counted) => { const had = wait.get(id) ?? { read: 0, yes: 0, no: 0 }; had[what] += 1; wait.set(id, had); soon() }
  const write = () => inTurn(async () => {
    if (timer) clearTimeout(timer); timer = undefined; if (!wait.size && !missed.size) return
    const some = [...wait], lost = [...missed.values()]; wait.clear(); missed.clear(); const now = Date.now(), zone = box.one('house', 'house')?.zone ?? 'UTC', day = dayAt(now, zone), first = dayAt(now - KEEPS_DAYS * 86_400_000, zone)
    box.quietly(() => {
      for (const [id, many] of some) { const one = box.one('helppage', id); if (one) box.patch('helppage', id, { ...(many.read ? { reads: tapped(one.reads, day, many.read, first) } : {}), ...(many.yes ? { yes: (one.yes ?? 0) + many.yes } : {}), ...(many.no ? { no: (one.no ?? 0) + many.no } : {}) }) }
      for (const { words, lang, n } of lost) { const had = box.all('helpmiss').find((one) => one.lang === lang && sameAsk(one.words, words)); if (had) box.patch('helpmiss', had.id, { n: had.n + n, day, at: now }); else box.put('helpmiss', { id: newId(), words, lang, n, day, at: now }) }
      const all = box.all('helpmiss'); if (all.length > MISSES) for (const one of [...all].sort((a, z) => Number(!!z.off) - Number(!!a.off) || a.n - z.n || a.at - z.at).slice(0, all.length - MISSES)) box.drop('helpmiss', one.id)
    })
    await box.settled()
  }).catch((error) => console.error(error))
  const reads = (request: Request, from: string, id: string) => { if (request.method === 'GET' && !isMachine(request.headers.get('user-agent')) && !reading(houseAt(from))) count(id, 'read') }
  const misses = (request: Request, from: string, q: string, lang: Lang) => { const words = kept(q); if (!words || isMachine(request.headers.get('user-agent')) || looking(houseAt(from))) return; const key = `${lang} ${words.toLowerCase()}`, had = missed.get(key); if (!had && missed.size >= MISSES) return; missed.set(key, { words, lang, n: (had?.n ?? 0) + 1 }); soon() }
  /** One voice for one answer a day: pressing twice changes nothing. */
  const votes = (from: string, id: string, how: 'yes' | 'no') => { const now = Date.now(), who = houseAt(from), key = `${who} ${id}`; if (told.size > 20_000) told.clear(); if (now - (told.get(key) ?? 0) < 24 * HOUR || voting(who)) return; told.set(key, now); count(id, how) }

  return {
    write, stop: async () => { if (timer) { clearTimeout(timer); await write() } },
    async open(request: Request, from: string): Promise<Response> {
      const url = new URL(request.url), house = box.one('house', 'house')!, [first = '', ...rest] = url.pathname.slice(HELP.length).split('/').filter(Boolean), spoken = LANGS.find((one) => one === first), lang = spoken ?? house.lang, [slug = '', ...more] = spoken ? rest : [first, ...rest]
      const site: Site = { here: box, house, lang, fonts, address, now: Date.now(), ...(isOn(house, 'shop') && mainShop(box)?.on ? { shop: `${MAIN}/` } : {}) }
      if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST' } })
      const bare = (answered: Response) => (request.method === 'HEAD' ? new Response(null, answered) : answered)
      if (!isOn(house, 'help') || !openPages(box).length) return bare(gone({ ...site, here: { all: () => [], one: () => undefined } as Site['here'] }))
      const page = (which: string): HelpPage | undefined => openPages(box).find((one) => one.slug === which)

      if (request.method === 'POST') {
        if (!ours(request)) return new Response(null, { status: 403 })
        const raw = await body(request, 20_000); if (!raw) return new Response(null, { status: 413 })
        const form = new URLSearchParams(new TextDecoder().decode(raw)), one = page(slug)
        if (one && !more.length) { const how = form.get('helped') === 'yes' ? 'yes' : 'no'; votes(from, one.id, how); return new Response(null, { status: 303, headers: { location: `${hrefOf(house, lang, one.slug)}?said=${how}#${how === 'no' && !house.help?.shut ? 'write' : 'told'}`, 'cache-control': 'no-store' } }) }
        if (slug !== 'write' || more.length || house.help?.shut) return gone(site)
        const cut = (name: string, most: number) => (form.get(name) ?? '').replace(/\r\n?/g, '\n').trim().slice(0, most), about = page(cut('of', 80)), note: Note = { name: cut('name', 80), reach: cut('reach', 120), words: cut('words', 2_000), ...(about ? { of: about.slug } : {}) }
        const back = (more_: Partial<Note>) => { const next: Site = { ...site, note: { ...note, ...more_ } }; return about ? answer(next, about) : front(next) }
        if (form.get('website')) return back({ sent: true })
        if (!note.words) return back({ stop: 'words' })
        if (!addressOk(note.reach) && !EMAIL.test(note.reach)) return back({ stop: 'reach' })
        if (writing(houseAt(from))) return back({ stop: 'slow' })
        const title = about && docFor(box, about, lang)?.doc.title, words = title ? `${title}: ${note.words}` : note.words, contact = { name: note.name || note.reach, ...(EMAIL.test(note.reach) ? { email: note.reach } : { phone: note.reach }) }
        const saved = await inTurn(async () => {
          await box.settled(); const was = box.saving, now = Date.now(), had = theirs(box, contact)
          // The same words sent twice are there once.
          if (had && box.all('turn').some((each) => each.thread === had.id && each.way === 'in' && each.at > now - HOUR && each.words.startsWith(words))) return true
          ask(box, { ...contact, came: cameBy(request, false) }, words, mainShop(box), now); const is = await box.settled(); return is === was || is.state === 'saved'
        })
        return back(saved ? { sent: true } : { stop: 'failed' })
      }

      if (spoken === house.lang) return new Response(null, { status: 302, headers: { location: `${hrefOf(house, lang, slug)}${url.search}`, 'cache-control': 'no-store' } })
      if (slug === 'map' && !more.length) return bare(map({ here: box, house, address }))
      if (slug === 'f') {
        const one = page(more[0] ?? ''), file = one && (await fileIn(box, keep, Object.values(one.docs), more[1] ?? '')); return file ? bare(file) : new Response(null, { status: 404 })
      }
      if (more.length) return bare(gone(site))
      if (slug) { const one = page(slug); if (!one) return bare(gone(site)); const said = url.searchParams.get('said'); if (!said) reads(request, from, one.id); return bare(answer(site, one, said === 'yes' || said === 'no' ? said : undefined)) }
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200), shelf = url.searchParams.get('shelf')
      if (q) { const { page: shown, knows } = found(site, q); if (!knows) misses(request, from, q, lang); return bare(shown) }
      return bare((shelf && shelfPage(site, shelf)) || front(site))
    },
  }
}
