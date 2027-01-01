// origin: siso build. What is done with a post, each as one step that undo takes back: written down, asked for, answered, put up by hand.
import type { Box } from '../base/box.ts'
import { newId, type Net, type Outlet, type Pitch, type PitchForm, type PitchTheme, type PitchTo, type Stint } from '../base/model.ts'
import { goodAt, type Good } from '../till/goods.ts'
import { maySayPitch } from './may.ts'
import { hasMoneyInPitch, heldBy, priceNow, refusesTyped } from './price.ts'
import { cleanBreaks, hasPrice, typedPrice, wrongOn, type Wrong } from './post.ts'

/** What stands in the form: strings, as they are typed. */
export interface Form { id: string; words: string; title: string; good: string; form: PitchForm | ''; theme: PitchTheme | ''; link: string; when: string; to: string[]; hidden: boolean; /** With no page yet: the first one, by its network and name. */ net: Net; page: string }
export const EMPTY: Form = { id: '', words: '', title: '', good: '', form: '', theme: '', link: '', when: '', to: [], hidden: false, net: 'facebook', page: '' }
export const formOf = (one: Pitch): Form => ({ ...EMPTY, id: one.id, words: one.words, title: one.title ?? '', good: one.good ?? '', form: one.form ?? '', theme: one.theme ?? '', link: one.link ?? '', when: one.when ?? '', to: one.to.map((each) => each.outlet), hidden: !!one.hidden })

export const addOutlet = (box: Box, net: Net, name: string): Outlet => box.all('outlet').find((one) => one.net === net && one.name.toLowerCase() === name.trim().toLowerCase()) ?? box.put('outlet', { id: newId(), net, name: name.trim(), by: box.me, at: Date.now() })
/** A draft, new or changed. Saving one that was asked for makes it a draft again: nobody says yes to words that move. */
export function savePitch(box: Box, form: Form): Pitch {
  return box.together(() => {
    const was = box.one('pitch', form.id), pages = form.to.length || !form.page.trim() ? form.to : [addOutlet(box, form.net, form.page).id]
    const link = form.link.trim(), title = form.title.trim()
    return box.put('pitch', { id: was?.id ?? newId(), words: cleanBreaks(form.words), ...(title ? { title } : {}), ...(form.good ? { good: form.good } : {}), ...(form.form ? { form: form.form } : {}), ...(form.theme ? { theme: form.theme } : {}), ...(link ? { link } : {}), ...(form.hidden ? { hidden: true } : form.when ? { when: form.when } : {}),
      state: 'draft', to: pages.map((outlet): PitchTo => ({ outlet, state: 'waits' })), by: was?.by ?? box.me, at: was?.at ?? Date.now() })
  })
}
export const goodFor = (box: Box, one: Pick<Pitch, 'good'>): Good | undefined => (one.good ? goodAt(box, one.good) : undefined)

export type Lacks = Wrong | { what: 'words' | 'page' | 'price' } | { what: 'typed'; typed: string }
/** What keeps a post from being asked for, all of it at once. */
export function lacksOf(box: Box, one: Pitch, good = goodFor(box, one)): Lacks[] {
  const nets = one.to.flatMap((each) => box.one('outlet', each.outlet)?.net ?? []), typed = typedPrice(one.words, box.one('house', 'house')!.currency)
  return [...(one.words.trim() ? [] : [{ what: 'words' as const }]), ...(nets.length ? [] : [{ what: 'page' as const }]), ...(hasPrice(one.words) && good?.price === undefined ? [{ what: 'price' as const }] : []), ...(typed && refusesTyped(box) ? [{ what: 'typed' as const, typed }] : []), ...wrongOn(one.words, !!good?.picture, nets)]
}
export function askPitch(box: Box, id: string): 'lacks' | undefined {
  const one = box.one('pitch', id); if (!one || one.state !== 'draft') return
  if (lacksOf(box, one).length) return 'lacks'
  const { said: _, ...rest } = one; box.put('pitch', { ...rest, state: 'asks' })
}
/** A yes takes the price as it is now with it, so what everybody reads is what somebody agreed to. */
export function yesPitch(box: Box, id: string, now = Date.now()): 'lacks' | 'own' | undefined {
  const one = box.one('pitch', id); if (!one || one.state === 'yes') return
  if (!maySayPitch(box, box.one('person', box.me), one.by, hasMoneyInPitch(box, one))) return 'own'
  if (lacksOf(box, one).length) return 'lacks'
  const price = priceNow(box, one)
  box.put('pitch', { ...one, state: 'yes', said: { by: box.me, at: now }, ...(price ? { price } : {}) })
}
export const noPitch = (box: Box, id: string, why: string, now = Date.now()) => { const one = box.one('pitch', id); if (one?.state === 'asks' && why.trim()) box.put('pitch', { ...one, state: 'draft', said: { by: box.me, at: now, no: why.trim() } }) }
/** Back to a draft, while none of it is out. */
export const reopenPitch = (box: Box, id: string) => { const one = box.one('pitch', id); if (!one || one.state === 'draft' || one.to.some((each) => each.state === 'out')) return; const { said: _s, price: _p, ...rest } = one; box.put('pitch', { ...rest, state: 'draft', to: one.to.map(({ outlet }) => ({ outlet, state: 'waits' as const })) }) }
const setTo = (box: Box, id: string, outlet: string, next: (was: PitchTo) => PitchTo) => { const one = box.one('pitch', id); if (one?.state === 'yes') box.patch('pitch', id, { to: one.to.map((each) => (each.outlet === outlet && each.state !== 'out' ? next(each) : each)) }) }
/** The price moved after the yes: it is asked again, with the new one. */
export const askAnew = (box: Box, id: string) => box.together(() => { reopenPitch(box, id); return askPitch(box, id) })
/** Somebody put it up themselves. Not one that is held: what it says is not what it costs. */
export const wentUp = (box: Box, id: string, outlet: string, url = '', now = Date.now()) => { const one = box.one('pitch', id); if (one && heldBy(box, one)) return 'price' as const; return void setTo(box, id, outlet, ({ why: _, ...was }) => ({ ...was, state: 'out', at: now, by: box.me, ...(/^https?:\/\/\S+$/i.test(url.trim()) ? { url: url.trim() } : {}) })) }
export const didNot = (box: Box, id: string, outlet: string, why: string, now = Date.now()) => setTo(box, id, outlet, (was) => ({ ...was, state: 'failed', at: now, why: why.trim(), tries: (was.tries ?? 0) + 1 }))
export const tryAgain = (box: Box, id: string, outlet: string) => setTo(box, id, outlet, ({ why: _w, at: _a, ...was }) => ({ ...was, state: 'waits' }))
export const planPitch = (box: Box, id: string, when: string) => { const one = box.one('pitch', id); if (!one) return; const { when: _, ...rest } = one; box.put('pitch', when ? { ...rest, when } : rest) }
/** What was only for us, once more for everybody: a new draft that needs a yes of its own. */
export const openCopy = (box: Box, one: Pitch): Pitch => savePitch(box, { ...formOf(one), id: '', hidden: false })
/** What the network says about it, written down by hand until something reads it. */
export const counted = (box: Box, id: string, outlet: string, seen: number, pressed: number) => { const one = box.one('pitch', id); if (one) box.patch('pitch', id, { to: one.to.map((each) => (each.outlet === outlet && each.state === 'out' ? { ...each, seen, pressed } : each)) }) }

/** Something that was done, written down in one's own name. */
export const wrote = (box: Box, what: Pick<Stint, 'did' | 'words'> & Partial<Pick<Stint, 'net' | 'to' | 'good' | 'pitch' | 'note'>>): Stint => box.put('stint', { id: newId(), did: what.did, words: what.words.trim(), ...(what.net ? { net: what.net } : {}), ...(what.to?.trim() ? { to: what.to.trim() } : {}), ...(what.good ? { good: what.good } : {}), ...(what.pitch ? { pitch: what.pitch } : {}), ...(what.note?.trim() ? { note: what.note.trim() } : {}), by: box.me, at: Date.now() })
/** A target for the week; nothing puts the usual one back. */
export const setAim = (box: Box, key: string, aim: number | undefined) => { const { [key]: _, ...rest } = box.one('house', 'house')?.aims ?? {}; box.patch('house', 'house', { aims: aim === undefined ? rest : { ...rest, [key]: Math.max(0, Math.min(1000, Math.round(aim))) } }) }
