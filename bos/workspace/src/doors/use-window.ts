// origin: siso build. A page outside, drawn inside the workspace: the same HTML, the same script, in a root of its own so that neither
// side's style reaches the other. Without a server this window is the outside: a booking made in it stands in the calendar beside it.
/// <reference path="../base/raw.d.ts" />
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { GROUNDS } from '@siso-blocks/bos'
import { useBox, type Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { went } from '../base/turn.ts'
import { heldFile, isOdd } from '../hatch/hatch.ts'
import { answer, FILE_BYTES, MOST_FILES, TAKEN, type Answer, type Form } from '../outside/answer.ts'
import type { Ctx } from '../outside/draw.ts'
import { behind, outHref } from './keys.ts'
import css from '../outside/out.css?raw'
import { run } from '../outside/run.ts'
import { readsOn } from '../outside/say.ts'
import type { Sent } from '../booking/book.ts'
import { deviceOf } from '../print/letters.ts'

let sheet: CSSStyleSheet | undefined
const dressed = () => { if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(`${tokens}${looks}:host{display:block;container-type:size;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.ws-o-root{min-block-size:100%}${css}`) } return sheet }
/** Who said on this page which customer they are. */
const known = new Set<string>(), urls = new Map<string, string | null>()
export interface Showing { /** "key/path". */ to: string; /** Drawn from what is handed in, not from an address. */ draw?: (on: Ctx) => string
  /** Only to look at: every page opens, nothing can be pressed. */ still?: boolean
  onEdit?: (key: string, words: string) => void; onDo?: (what: string, on: string) => void; onWent?: (to: string) => void; onSent?: (answer: Answer) => void; onTitle?: (title: string) => void }
export function ctxFor(box: Box, key: string, { still, edit, zone, again }: { still?: boolean; edit?: boolean; zone?: string; again?: () => void } = {}): Ctx {
  const kept = (id: string): string | undefined => {
    const own = box.one('file', id)?.url; if (own) return own
    if (!urls.has(id)) { urls.set(id, null); void box.source.openFile?.(id).then((blob) => { if (blob) { urls.set(id, URL.createObjectURL(blob)); again?.() } }, () => urls.delete(id)) }
    return urls.get(id) ?? undefined
  }
  return { box, now: Date.now(), key, zone: readsOn(box, zone), href: (to) => (still || edit ? '#' : `#/outside/see/${to}`), pic: (ref) => (!ref ? undefined : ref.startsWith('kept:') ? kept(ref.slice(5)) : GROUNDS.find((one) => one.name === ref)?.url ?? (/^(https?:|data:image\/|blob:|\/|\.)/.test(ref) ? ref : undefined)), file: kept, known: (thread) => !!still || known.has(thread), from: box.one('house', 'house')?.lang === 'vi' ? 'cửa sổ này' : 'this window', device: deviceOf(navigator.userAgent), slow: () => false, ...(edit ? { edit } : {}) }
}
/** A form that asks one thing at a time, as it begins. */
const first = (page: HTMLElement) => { const form = page.querySelector('.ws-o-asks[data-one]'); if (form) for (const [n, one] of [...form.querySelectorAll<HTMLElement>('fieldset, footer > *')].entries()) { one.style.animation = 'none'; one.hidden = one.tagName === 'FIELDSET' ? n > 0 : !(one.dataset.turn === '1' || one.className === 'ws-o-far') }; const bar = page.querySelector<HTMLElement>('.ws-o-far i'); if (bar) bar.style.inlineSize = '20%' }
const split = (to: string) => { const [path = '', query = ''] = to.split('?'); return { path: path.split('/').filter(Boolean).map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(query)) } }
async function formOf(form: FormData): Promise<{ form: Form; blobs: Map<string, File> }> {
  const out: Form = { values: {}, files: {} }, blobs = new Map<string, File>()
  for (const [name, value] of form) {
    if (typeof value === 'string') { (out.values[name] ??= []).push(value); continue }
    if (!value.size || value.size > FILE_BYTES || !TAKEN.test(value.type) || (out.files[name]?.length ?? 0) >= MOST_FILES) continue
    const one: Sent = { id: newId(), name: value.name.slice(0, 120), type: value.type, size: value.size, ...(isOdd(value.type, new Uint8Array(await value.slice(0, 400).arrayBuffer())) ? { odd: true } : {}) }
    ;(out.files[name] ??= []).push(one); blobs.set(one.id, value)
  }
  return { form: out, blobs }
}
/** What a customer does here is theirs: it goes past our own undo. */
export async function askHere(box: Box, to: string, sent?: FormData, still?: boolean, again?: () => void): Promise<Answer> {
  const { path, q } = split(to), given = sent ? await formOf(sent) : undefined, on = ctxFor(box, path[0] ?? '', { still, zone: given?.form.values.zone?.[0] || q.zone, again }); let got!: Answer
  if (given) box.quietly(() => { got = answer(on, path, q, given.form) }); else got = answer(on, path, q)
  if (got.knows) known.add(got.knows)
  for (const [id, file] of given?.blobs ?? []) if (box.one('file', id) || heldFile(box, id)) { urls.set(id, URL.createObjectURL(file)); await box.source.keepFile?.(id, file) }
  return got
}
export function useWindow(host: RefObject<HTMLDivElement | null>, showing: Showing) {
  const box = useBox(), last = useRef(showing), { to, still } = showing, edit = !!showing.onEdit, drawn = !!showing.draw, redraw = useRef<() => void>(undefined)
  useEffect(() => { last.current = showing; if (showing.draw) redraw.current?.() })
  useEffect(() => {
    const at = host.current!, root = at.shadowRoot ?? at.attachShadow({ mode: 'open' }), page = document.createElement('div'); let wait = 0, over = false, runs: ReturnType<typeof run> | undefined, was = ''
    root.adoptedStyleSheets = [dressed()]; page.className = 'ws-o-root'; root.replaceChildren(page)
    const again = () => { clearTimeout(wait); wait = window.setTimeout(() => { if (!over) void draw() }, 60) }
    const ready = () => { for (const one of root.querySelectorAll<HTMLElement>('[data-edit]')) { one.contentEditable = 'plaintext-only'; one.spellcheck = false } }
    async function draw() {
      const { draw: own } = last.current
      if (runs && !still && !own) return runs.again()
      if (edit && root.activeElement?.closest('[data-edit]')) return
      const html = own ? own(ctxFor(box, to, { still, edit, again })) : (await askHere(box, to, undefined, still, again)).html
      if (over || html === was) return
      was = html; page.innerHTML = html; if (edit) ready(); else if (still) first(page)
    }
    redraw.current = again
    const press = (event: Event) => {
      const target = event.target as Element, tool = target.closest<HTMLElement>('[data-do]'), save = target.closest('[data-save]'), jump = target.closest<HTMLAnchorElement>('a[href^="#ws-o-"]')
      if (tool) { const [what = '', on = ''] = tool.dataset.do!.split(':'); last.current.onDo?.(what, on) }
      if (save?.getAttribute('data-save') === 'pdf') { event.preventDefault(); const found = behind(box, (runs?.at() ?? to).split(/[/?]/)[0]!); if (!still && found && 'letter' in found) void import('../print/here.ts').then(({ saveLetter }) => saveLetter(box, found.letter)) }
      else if (save && runs) { event.preventDefault(); void askHere(box, `${runs.at().split(/[/?]/)[0]}/ics`).then(({ ics }) => { if (ics) { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); link.download = 'booking.ics'; link.click() } }) }
      if (jump) { event.preventDefault(); root.querySelector(jump.getAttribute('href')!)?.scrollIntoView({ behavior: 'smooth' }) }
      if ((still || edit) && target.closest('a,button,summary,label')) event.preventDefault()
    }
    const left = (event: Event) => { const one = (event.target as Element).closest?.<HTMLElement>('[data-edit]'); if (one) last.current.onEdit?.(one.dataset.edit!, (one.innerText ?? '').trim()) }
    const keys = (event: Event) => { const key = event as KeyboardEvent, one = (key.target as Element).closest?.<HTMLElement>('[data-edit]'); if (one && !key.isComposing && (key.key === 'Escape' || (key.key === 'Enter' && one.tagName === 'H1'))) { key.preventDefault(); one.blur() } }
    root.addEventListener('click', press); root.addEventListener('focusout', left); root.addEventListener('keydown', keys)
    const begin = async () => {
      await draw()
      if (over || still || edit || last.current.draw) return
      runs = run(root, { most: FILE_BYTES, many: MOST_FILES, ask: async (where, form) => { const got = await askHere(box, where, form, false, again); if (form && !where.endsWith('/seen')) last.current.onSent?.(got); if (got.title) last.current.onTitle?.(got.title); return got }, went: (where) => last.current.onWent?.(where) }, to)
    }
    void begin()
    const stop = box.subscribe(again)
    return () => { over = true; clearTimeout(wait); stop(); runs?.stop(); root.removeEventListener('click', press); root.removeEventListener('focusout', left); root.removeEventListener('keydown', keys); redraw.current = undefined }
  }, [box, host, to, still, edit, drawn])
}
/** A page drawn at its own width and shown as large as there is room. */
export function useScale(frame: RefObject<HTMLElement | null>, wide: number) {
  useEffect(() => {
    const at = frame.current!, fit = () => at.style.setProperty('--by', String(at.clientWidth / wide)), eye = new ResizeObserver(fit)
    fit(); eye.observe(at)
    return () => eye.disconnect()
  }, [frame, wide])
}
/** Puts `text` on the clipboard, and says so for a moment. */
export function useCopied(text: string): [boolean, () => void] {
  const [did, setDid] = useState(0)
  useEffect(() => { if (!did) return; const wait = setTimeout(() => setDid(0), 1600); return () => clearTimeout(wait) }, [did])
  return [did > 0, () => { void navigator.clipboard.writeText(text).then(() => setDid((n) => n + 1), () => {}) }]
}
export const addressFor = (box: Box, key: string) => { const to = outHref(key, !!box.source.rules); return new URL(to, location.href).href }
const inHash = () => /^#\/outside\/see\/(.+)$/.exec(location.hash)?.[1]
/** The page and the address of the browser, kept together: forward by pressing, back with its own button. */
export function useReturn(first: string) {
  const [at, setAt] = useState(() => ({ to: inHash() ?? first, n: 0 }))
  useEffect(() => { const back = () => { const to = inHash(); if (to) setAt((was) => ({ to, n: was.n + 1 })) }; window.addEventListener('popstate', back); return () => window.removeEventListener('popstate', back) }, [])
  return { ...at, went: useCallback((to: string) => { if (inHash() !== to) went(`#/outside/see/${to}`) }, []) }
}
