// origin: siso build. The door of the open jobs: "/jobs". Anybody may read them and send us their papers there; only whoever looks after the job and the owners read what came,
// never an agent. Sent twice, it is one application.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Kept, type Lang } from '../base/model.ts'
import { EMAIL } from '../booking/book.ts'
import { isOn } from '../own/block.ts'
import { FILE_BYTES, MOST_FILES } from '../outside/answer.ts'
import { saysNot, typeFor } from '../outside/take.ts'
import { fileIn, put } from '../outside/web-sheet.ts'
import { houseAt, sentBy } from '../server/outside.ts'
import type { Keep } from '../server/sql.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { mainShop, MAIN } from '../shop/shops.ts'
import { slowed } from '../wires/web.ts'
import type { Hopeful, Opening } from './kinds.ts'
import { hrefOf, JOBS, letterFor, newLetter, openNow } from './jobs.ts'
import { front, gone, job, map, type JobSite, type Sent } from './site.ts'
import { JOB_SAYS } from './site-words.ts'

const HOUR = 3_600_000, WORDS = 60_000
/** From one house in an hour, and from everywhere in a day. */
const ONE = 6, ALL = 400

export function openJobsDoor({ box, keep, inTurn, body, ours, mails, fonts = '', address }: { box: Box; keep: Pick<Keep, 'file' | 'putFile'>; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; /** Does it come from a page of ours? */ ours: (request: Request) => boolean; /** Mail leaves this house. */ mails: () => Promise<boolean>; fonts?: string; address?: string | undefined }) {
  const writing = slowed(ONE, HOUR), all = slowed(ALL, 24 * HOUR), read = sentBy(body)
  /** Kept as one application: whoever sends it again within the hour puts it right. */
  async function take(opening: Opening, sent: Sent, files: { card: Omit<Kept, 'of'>; blob: File }[], lang: Lang, mailed: boolean): Promise<boolean> {
    for (const { card, blob } of files) await keep.putFile(card.id, { bytes: new Uint8Array(await blob.arrayBuffer()), type: card.type, by: '' })
    return inTurn(async () => {
      await box.settled(); const was = box.saving, now = Date.now(), mail = fold(sent.mail), had = box.all('hopeful').find((one) => one.opening === opening.id && !one.end && !!one.email && fold(one.email) === mail && now - one.at < HOUR), id = had?.id ?? newId()
      const told = { name: sent.name, email: sent.mail, ...(sent.phone ? { phone: sent.phone } : {}), ...(sent.words ? { words: sent.words } : {}), ...(Object.keys(sent.answers).length ? { answers: sent.answers } : {}), ...(files.length || had?.files ? { files: [...(had?.files ?? []), ...files.map(({ card }) => card.id)].slice(-2 * MOST_FILES) } : {}), ...(sent.keep ? { keep: true as const } : {}), ...(sent.came ? { came: sent.came } : {}), lang }
      box.quietly(() => {
        for (const { card } of files) box.put('file', { ...card, of: `hopeful/${id}` })
        if (had) return void box.patch('hopeful', id, told)
        const house = box.one('house', 'house')!, lead = box.one('person', opening.lead), one: Hopeful = { id, opening: opening.id, step: opening.steps[0]!.id, by: '', at: now, ...told }
        box.put('hopeful', { ...one, ...(mailed ? { letters: [{ ...newLetter(box, 'got', letterFor(house, opening, one, 'got', lead?.name ?? house.name)), by: opening.lead }] } : {}) })
        for (const to of new Set([opening.lead, ...(opening.team ?? [])])) if (box.one('person', to) && !box.one('person', to)!.left) box.put('notice', { id: newId(), to, by: '', at: now, words: house.lang === 'vi' ? `${sent.name} ứng tuyển ${opening.title}` : `${sent.name} applied as ${opening.title}`, on: { of: 'hopeful', id } })
      })
      const is = await box.settled(); return is === was || is.state === 'saved'
    })
  }
  return async function open(request: Request, from: string): Promise<Response> {
    const url = new URL(request.url), house = box.one('house', 'house')!, [first = '', ...rest] = url.pathname.slice(JOBS.length).split('/').filter(Boolean), spoken = (['en', 'vi'] as const).find((one) => one === first), lang = spoken ?? house.lang, [slug = '', ...more] = spoken ? rest : [first, ...rest]
    const site: JobSite = { here: box, house, lang, fonts, address, day: dayAt(Date.now(), house.zone ?? 'UTC'), ...(isOn(house, 'shop') && mainShop(box)?.on ? { shop: `${MAIN}/` } : {}) }, nobody: JobSite['here'] = { all: () => [], one: () => undefined }
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST' } })
    const bare = (answered: Response) => (request.method === 'HEAD' ? new Response(null, answered) : answered)
    if (!isOn(house, 'hiring')) return bare(gone({ ...site, here: nobody }))
    const one = openNow(box, site.day).find((each) => each.slug === slug)

    if (request.method === 'POST') {
      if (!ours(request)) return new Response(null, { status: 403 })
      if (!one || more.length) return gone(site)
      const t = JOB_SAYS[lang], blank: Sent = { name: '', mail: '', phone: '', words: '', answers: {}, keep: false, came: '' }, got = await read(request, MOST_FILES * FILE_BYTES + WORDS)
      if (!got) return job({ ...site, sent: { ...blank, stop: { at: 'files', says: t.big } } }, one)
      const said = (name: string, most: number) => (got.form.values[name]?.[0] ?? '').replace(/\r\n?/g, '\n').trim().slice(0, most), files = got.form.files.files ?? []
      const sent: Sent = { name: said('name', 80), mail: said('mail', 120), phone: said('phone', 40), words: said('words', 4_000), keep: said('keep', 3) === 'yes', came: said('from', 40), files: files.length > 0, answers: Object.fromEntries(one.asks.flatMap((ask) => { const words = said(`a-${ask.id}`, 2_000); return words && (ask.as !== 'yes' || words === 'yes' || words === 'no') ? [[ask.id, words]] : [] })) }
      const stop = (at: string, says: string) => job({ ...site, sent: { ...sent, stop: { at, says } } }, one), thanks = () => job(site, one, sent.mail)
      if (said('website', 80)) return thanks()
      if (!sent.name) return stop('name', t.needName)
      if (!EMAIL.test(sent.mail)) return stop('mail', t.needMail)
      const lacks = one.asks.find((ask) => ask.must && !sent.answers[ask.id]); if (lacks) return stop(`a-${lacks.id}`, put(t.needAnswer, { ask: lacks.words }))
      const odd = files.filter((file) => file.odd).map((file) => ({ name: file.name, why: 'kind' as const })), lost = [...got.lost, ...odd]; if (lost.length) return stop('files', saysNot(lost, MOST_FILES, lang === 'vi'))
      if (writing(houseAt(from)) || all('all')) return stop('', t.slow)
      const now = Date.now(), cards = files.flatMap((file) => { const blob = got.blobs.get(file.id); return blob ? [{ blob, card: { id: file.id, name: file.name, folder: null, type: typeFor(blob), size: file.size, by: '', at: now } }] : [] })
      return (await take(one, sent, cards, lang, await mails())) ? thanks() : stop('', t.failed)
    }

    if (spoken === house.lang) return new Response(null, { status: 302, headers: { location: `${hrefOf(house, lang, slug)}${url.search}`, 'cache-control': 'no-store' } })
    if (slug === 'map' && !more.length) return bare(map(site))
    if (slug === 'f') { const about = openNow(box, site.day).find((each) => each.slug === more[0]), file = about && (await fileIn(box, keep, Object.values(about.docs), more[1] ?? '')); return file ? bare(file) : new Response(null, { status: 404 }) }
    if (more.length || (slug && !one)) return bare(gone(site))
    const came = (url.searchParams.get('from') ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 40)
    return bare(one ? job(came ? { ...site, sent: { name: '', mail: '', phone: '', words: '', answers: {}, keep: false, came } } : site, one) : front(site))
  }
}
