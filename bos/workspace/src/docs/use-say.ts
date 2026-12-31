// origin: siso build. What the comment box knows: the kept draft, who and what stands behind its "@", and who will hear of it.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import type { Person, Remark } from '../base/model.ts'
import { asked, draftAt, keepDraft, namesIn, namesOut, nearest, useDraft } from '../talk/api.ts'
import { live } from './pages.ts'
import { hears, newlyNamed, opens } from './remark.ts'

export interface Offer { id: string; label: string; line?: string; person?: Person; icon?: string; row?: boolean }
export interface Saying { on: Remark['on']; /** The thread it answers. */ under?: string; /** One's own comment, whose words are being changed. */ edit?: Remark; focus?: boolean; onSay: (words: string) => void; /** It is done, or left as it was. */ onStop?: () => void }

export function useSay({ on, under, edit, focus, onSay, onStop }: Saying) {
  const box = useBox(), people = usePeople(), input = useRef<HTMLTextAreaElement>(null)
  const at = draftAt(box.me, edit ? `edit:${edit.id}` : `${on.of}:${on.id}`, under), kept = useDraft(at), draft = edit && !kept.at ? { ...kept, ...namesOut(edit.words, nameOf(box)) } : kept, [caret, setCaret] = useState(0), [mark, setMark] = useState(0), [shut, setShut] = useState(-1)
  const ask = asked(draft.words, caret, Object.keys(draft.names)), offers = useOffers(on, ask && shut !== ask.from ? ask.query : null), chosen = Math.min(mark, offers.length - 1)
  const said = draft.words.trim() ? namesIn(draft.words, draft.names, [...people.values()].filter((one) => !one.left)) : ''
  // Asked again whenever somebody speaks, so the line is never behind.
  void useAll('remark')
  const to = said ? (edit ? newlyNamed(box, edit, said) : hears(box, on, said, under)).map((one) => people.get(one.id)!) : []
  const keep = (words: string, names = draft.names) => keepDraft(at, { ...draft, words, names })
  const stop = () => { keepDraft(at, null); onStop?.() }
  const send = () => { if (!said) return; onSay(said); setShut(-1); stop() }
  const type = (words: string, now: number) => { keep(words); setCaret(now); setMark(0); if (shut >= 0 && words[shut] !== '@') setShut(-1) }
  const pick = (one: Offer) => {
    if (!ask) return
    const before = `${draft.words.slice(0, ask.from)}@${one.label} `, end = before.length
    keep(before + draft.words.slice(caret).replace(/^ /, ''), { ...draft.names, [one.label]: one.id }); setCaret(end); setMark(0)
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(end, end) })
  }
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0, open = offers.length > 0
    if (open && step) { event.preventDefault(); setMark((chosen + step + offers.length) % offers.length) }
    else if (open && (event.key === 'Enter' || event.key === 'Tab')) { event.preventDefault(); pick(offers[chosen]!) }
    else if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setShut(ask!.from) }
    else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() }
    else if (event.key === 'Escape' && onStop) { event.preventDefault(); event.stopPropagation(); stop() }
  }
  const moved = () => { const now = input.current?.selectionStart ?? 0; if (now !== caret) { setCaret(now); setMark(0) } }
  useEffect(() => { const one = input.current; if (focus && one) { one.focus(); one.setSelectionRange(one.value.length, one.value.length) } }, [focus])
  // What comes up under the words is never below the edge of a phone.
  const more = offers.length ? 'names' : said ? 'told' : ''
  useEffect(() => { if (more && input.current === document.activeElement) input.current?.form?.scrollIntoView?.({ block: 'nearest' }) }, [more])
  return { input, stop, words: draft.words, said, to, offers, chosen, setMark, send, type, pick, keys, moved, leave: () => { if (ask) setShut(ask.from) } }
}

/** People first, and of them whoever has to do with it already; then pages and rows. Nothing is read until an "@" is typed. */
function useOffers({ of, id }: Remark['on'], query: string | null): Offer[] {
  const box = useBox(), asks = query !== null
  const all = useMemo((): Offer[] => { if (!asks) return []; const near = new Set(hears(box, { of, id }, '').map((one) => one.id)); return [
    ...box.all('person').filter((one) => one.id !== box.me && !one.left && !one.agent && opens(box, one, { of, id })).sort((a, z) => Number(near.has(z.id)) - Number(near.has(a.id))).map((one): Offer => ({ id: `person:${one.id}`, label: one.name, line: one.role, person: one })),
    ...live(box.all('doc')).filter((one) => one.title).map((one): Offer => ({ id: `doc:${one.id}`, label: one.title, icon: one.icon })),
    ...box.all('row').filter((one) => !one.bin).map((one): Offer => { const table = box.one('table', one.table); return { id: `row:${one.id}`, label: rowName(box, one.id), line: table?.name, icon: table?.icon, row: true } }).filter((one) => one.label),
  ] }, [asks, box, of, id])
  return useMemo(() => (query === null ? [] : nearest(all, query, 5)), [all, query])
}
