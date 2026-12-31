// origin: siso build. What the server does by itself for our letters. When one may go, what it says and who gets it is written down once, beside the workspace; then so many are put
// in line as today's mails still leave room for, a share always kept for orders and codes. Each is put together only when it leaves. Runs on the server only.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import type { Block } from '../docs/door.ts'
import { isOn } from '../own/block.ts'
import type { Leaving, Send } from '../server/send.ts'
import type { Keep } from '../server/sql.ts'
import { openKeys } from './keys.ts'
import type { Newsletter } from './kinds.ts'
import { docFor, halfOf, hrefOf, LANGS, reads, readersFor, wrongLetter } from './letters.ts'
import { forReader, mailOf, type Made } from './mail.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
/** So long somebody may take to press the button in the first mail; then we forget them. */
const WAITS = 14 * DAY
/** So much of a day's mails stays free for orders, codes and answers. */
const KEPT_FREE = 0.2, /** In line at one time. */ AT_ONCE = 400
/** One letter as it goes out: what it says in each language, and who gets it. */
interface Held { made: Partial<Record<Lang, Made>>; to: string[] }
/** Where the links of a letter that is out lead, in the order they stand in it. */
export async function linksAt(secrets: Pick<Keep['secrets'], 'get'>, id: string): Promise<string[]> { const said = /^[\w-]{1,80}$/.test(id) ? await secrets.get(`news/${id}/links`) : null; return said ? (JSON.parse(said) as string[]) : [] }

export function openLetters({ box, keep, send, inTurn, address, soon }: { box: Box; keep: Pick<Keep, 'secrets'>; send: () => Pick<Send, 'add' | 'rules' | 'room' | 'tally'>; inTurn: <T>(run: () => Promise<T>) => Promise<T>; address?: string | undefined; /** Something waits to be sent. */ soon: () => void }) {
  const base = address?.replace(/\/$/, ''), keys = openKeys(keep.secrets), warm = new Map<string, Held>()
  const held = async (id: string) => { const had = warm.get(id) ?? (JSON.parse((await keep.secrets.get(`news/${id}/held`)) ?? 'null') as Held | null); if (had) { warm.clear(); warm.set(id, had) } return had ?? undefined }
  const own = (about: string) => { const [letter = '', reader = ''] = about.split('/'); return { letter: box.one('newsletter', letter), reader: box.one('reader', reader) } }
  const patch = (id: string, part: Partial<Newsletter>) => inTurn(async () => { box.quietly(() => { if (box.one('newsletter', id)) box.patch('newsletter', id, part) }); await box.settled() })
  const madeIn = (one: Newsletter, lang: Lang, links?: string[]): Made | undefined => { const said = docFor(box, one, lang), house = box.one('house', 'house')!; return said ? mailOf({ house, lang: said.lang, title: said.doc.title, blocks: said.doc.body as Block[], at: base!, id: one.id, slug: one.slug, ...(links ? { links } : {}) }) : undefined }

  async function tries(now: number): Promise<number> {
    let n = 0
    for (const one of box.all('newsletter')) {
      if (!one.try || one.try.went || one.try.not) continue
      const who = box.one('person', one.try.by), house = box.one('house', 'house')!, made = madeIn(one, house.lang), said = who?.email && made ? await send().add({ once: `news.try.${one.id}.${one.try.at}`, way: 'email', to: who.email, ...forReader(made, { out: `${base}${hrefOf(house, house.lang)}`, sign: '' }), head: made.head, kind: 'try', about: one.id, by: who.id, alone: false, until: now + HOUR }, now) : { not: 'address' as const }
      await patch(one.id, { try: { ...one.try, ...('not' in said && said.not !== 'twice' ? { not: said.not === 'stopped' ? 'stopped' as const : 'address' as const } : { went: now }) } }); n += 1
    }
    return n
  }
  async function begin(one: Newsletter, now: number): Promise<Newsletter | undefined> {
    const links: string[] = [], made: Held['made'] = {}; for (const lang of LANGS) { const doc = box.one('doc', one.docs[lang]); if (doc && !doc.bin) made[lang] = madeIn(one, lang, links)! }
    const to = readersFor(box, one.whom, now).map((each) => each.id).sort(); if (!to.length) return
    await keep.secrets.put(`news/${one.id}/links`, JSON.stringify(links)); await keep.secrets.put(`news/${one.id}/held`, JSON.stringify({ made, to } satisfies Held)); warm.clear(); await patch(one.id, { out: { at: now, many: to.length, sent: 0 } }); return box.one('newsletter', one.id)
  }
  async function on(one: Newsletter, now: number): Promise<number> {
    const all = await held(one.id), out = one.out!; if (!all) { await patch(one.id, { out: { ...out, done: now } }); return 0 }
    const { left, day } = await send().room('email', now), at = Number((await keep.secrets.get(`news/${one.id}/at`)) ?? 0), some = one.go ? all.to.slice(at, at + Math.max(0, Math.min(AT_ONCE, left - Math.ceil(day * KEPT_FREE)))) : []; let n = 0
    for (const id of some) {
      const reader = box.one('reader', id); if (!reader || !reads(reader)) continue
      const lang = all.made[reader.lang] ? reader.lang : LANGS.find((each) => all.made[each])!, second = one.other?.[lang]?.trim(), head = second && halfOf(one.id, id) === 1 ? second : all.made[lang]!.head
      const said = await send().add({ once: `news.${one.id}.${id}`, way: 'email', to: reader.email, head, words: '', kind: 'news', about: `${one.id}/${id}`, by: one.go!.by, alone: true, until: now + 3 * DAY }, now); if ('id' in said) n += 1
    }
    const next = at + some.length; if (some.length) await keep.secrets.put(`news/${one.id}/at`, String(next))
    // Stopped by a person, or nobody left to write to: what went is what there is.
    const { gone, waits } = await send().tally('news', `${one.id}/`), done = !waits && (!one.go || next >= all.to.length), many = out.many - (some.length - n)
    if (done || gone !== out.sent || many !== out.many) await patch(one.id, { out: { ...out, sent: gone, many, ...(done ? { done: now } : {}) } }); return n
  }
  return {
    async look(now = Date.now()): Promise<number> {
      const house = box.one('house', 'house'); if (!house || !isOn(house, 'news')) return 0
      const old = box.all('reader').filter((one) => !one.yes && !one.left && one.at < now - WAITS); if (old.length) await inTurn(async () => { box.quietly(() => { for (const one of old) box.drop('reader', one.id) }); await box.settled() })
      if (!base || (await send().rules()).on.email !== true) return old.length
      let n = await tries(now)
      for (const one of box.all('newsletter')) {
        if (one.out ? one.out.done : !one.go || one.go.at > now) continue
        const goes = one.out ? one : wrongLetter(box, one) ? undefined : await begin(one, now); if (goes) n += await on(goes, now)
      }
      if (n) soon(); return n + old.length
    },
    /** Asked right before it leaves: they may have left, or a person may have stopped it. */
    wants: ({ kind, about }: Leaving): boolean => { if (kind === 'join') return !!box.one('reader', about); if (kind !== 'news') return true; const { letter, reader } = own(about); return !!letter?.go && !!reader && reads(reader) },
    /** The mail itself, for this one reader. */
    async made({ kind, about }: Leaving) {
      if (kind !== 'news') return; const { letter, reader } = own(about), all = letter && (await held(letter.id)), made = reader && all && (all.made[reader.lang] ?? all.made[LANGS.find((each) => all.made[each])!]); if (!made) return
      const mine = await keys, half = halfOf(letter.id, reader.id), stop = `${base}${hrefOf(box.one('house', 'house')!, reader.lang)}out/${await mine.keyOf('out', reader.id)}?of=${letter.id}`
      return { ...forReader(made, { out: stop, sign: await mine.signOf(letter.id, reader.id, half) }), stop }
    },
  }
}
