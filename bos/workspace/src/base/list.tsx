// origin: siso build. What every page with a list draws the same way: the figure it is about, and in a row the face or the picture somebody knows it by.
import { useState, type ReactNode } from 'react'
import { Button, Live } from '@siso-blocks/bos/ui'
import { ChevronDown } from 'lucide-react'
import { ContactFace } from './bust.tsx'
import { Picture } from './picture.tsx'
import '../goods/goods.css'
import { TONE } from './glyph.tsx'
import type { Tone } from './model.ts'
import { words } from './words.ts'
import { useStrip } from './use-strip.ts'
import './list.css'

const useT = words({ made: 'What it is made of' }, { made: 'Gồm những gì' })

/** What a sum is of: the sum of one thing does not roll into the sum of another, and only the same words with another count are the same thing. */
const about = (says: ReactNode) => (typeof says === 'string' ? says.replace(/[\d.,\s]+/g, '') : '')
export interface Part { id: string; sum: number; shown: string; says: string; tone: Tone; go?: () => void }
/** One figure, what it is, and what it is made of. `children` stands at its right: a line, some bars. A phone shows the figure and the
 *  bar; what they are made of opens under them. */
export function Top({ figure, says, parts = [], line, children, apart }: { figure: string; says: ReactNode; parts?: Part[]; /** The parts are counted each for itself and overlap: no bar, only the counts. */ apart?: boolean; line?: ReactNode; children?: ReactNode }) {
  const some = parts.filter((one) => one.sum > 0), t = useT(), [open, setOpen] = useState(false)
  // A phone has room for about 36 small letters beside the button, 38 where there is none; one of the figure is as wide as two of them. A word that fits stands beside its figure.
  const long = figure.length > 6 && !(typeof says === 'string' ? figure.length * 2 + says.length <= (some.length ? 36 : 38) : figure.length < 8)
  return (
    <section className="ws-top" data-open={open || undefined} data-long={long || undefined}>
      <div>
        <strong style={{ '--n': figure.length } as Record<string, number>}><Live key={about(says)}>{figure}</Live></strong><span>{says}</span>
        {some.length ? <button type="button" className="ws-top-made" aria-expanded={open} aria-label={t.made} onClick={() => setOpen(!open)}><ChevronDown size={18} aria-hidden="true" /></button> : null}
        {some.length > 1 && !apart ? <div className="ws-split" aria-hidden="true">{some.map((one) => <i key={one.id} data-tone={one.tone} style={{ flexGrow: one.sum, ...TONE[one.tone] }} />)}</div> : null}
        {some.length ? <ul>{some.map((one) => { const says = <><b><Live>{one.shown}</Live></b> {one.says}</>; return <li key={one.id} style={TONE[one.tone]}>{one.go ? <button type="button" onClick={one.go}>{says}</button> : <span>{says}</span>}</li> })}</ul> : null}
        {line ? <p>{line}</p> : null}
      </div>
      {children ? <figure>{children}</figure> : null}
    </section>
  )
}
/** Short facts beside each other with a dot between them. Where they do not fit on one line the next one starts the next line, and no dot is left at an end. */
export function Dots({ of }: { of: (string | undefined)[] }) {
  return <span className="ws-dots">{of.filter(Boolean).map((one, n) => <span key={n}>{n ? <i> · </i> : null}{one}</span>)}</span>
}
/** Its name, and under it what tells it from the next one. With the picture of a thing or the letters of a person or a firm before it. */
export function Two({ top, under, who, picture, mark }: { top: ReactNode; under?: ReactNode; /** Whose letters stand before it. */ who?: string; /** The picture before it; empty is a thing without one. */ picture?: string; /** A drawn mark before it, where there is nobody and no picture: a till, a bank. */ mark?: ReactNode }) {
  const said = <span className="ws-duo"><span>{top}</span>{under ? <span>{under}</span> : null}</span>
  if (mark) return <span className="ws-faced"><span className="ws-mark" aria-hidden="true">{mark}</span>{said}</span>
  return who === undefined && picture === undefined ? said : <span className="ws-faced">{picture === undefined ? <ContactFace name={who || '?'} size={40} /> : <Picture small soon {...(picture ? { src: picture } : {})} />}{said}</span>
}
/** The pages of one place, as links under one line: each has its own address, so it opens in a new tab and Back works. */
export function PageTabs({ label, at, all }: { label: string; at: string; all: { id: string; label: string; href: string }[] }) {
  const strip = useStrip<HTMLElement>(at)
  return all.length > 1 ? <nav ref={strip} className="ws-tabs" data-strip="" aria-label={label}>{all.map((one) => <a key={one.id} href={one.href} aria-current={one.id === at ? 'page' : undefined}>{one.label}</a>)}</nav> : null
}

/** Replace the visible window, including on phones. A long session never accumulates old rows. */
export const PAGE_SIZE = 50
const usePages = words({ back: 'Previous', more: 'Load more' }, { back: 'Trang trước', more: 'Xem thêm' })
function PageSteps({ page, pages, go }: { page: number; pages: number; go: (page: number) => void }) {
  const t = usePages()
  return <span>
    <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => go(page - 1)}>{t.back}</Button>
    <span aria-live="polite">{page} / {pages}</span>
    <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => go(page + 1)}>{t.more}</Button>
  </span>
}
export const pageControls = (page: number, pages: number, go: (page: number) => void) =>
  pages > 1 ? <PageSteps page={page} pages={pages} go={go} /> : null
