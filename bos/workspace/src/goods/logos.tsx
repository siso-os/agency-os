// origin: siso build. The logos of the brands a business sells, each on its own white tile. A whole folder can be dropped at once: every file finds its
// brand by its name, and what finds none asks whose it is.
import { useRef, useState, type CSSProperties } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { PickOne } from '@siso-blocks/bos/desk'
import { Nothing } from '../base/nothing.tsx'
import { Bar } from '../base/page-bar.tsx'
import { count } from '../base/words.ts'
import { heapsOf } from './list.ts'
import { useLogosT } from './logos-words.ts'
import { useLogos } from './use-logos.ts'
import { useThings } from './use.ts'
import { useT } from './words.ts'
import './logos.css'

export default function Logos() {
  const t = useT(), l = useLogosT(), brands = heapsOf(useThings(), 'brand'), names = brands.map((one) => one.name), { of, busy, loose, take, away, settle } = useLogos(names)
  const pick = useRef<HTMLInputElement>(null), meant = useRef<string>(undefined), [over, setOver] = useState(false)
  const choose = (brand?: string) => { meant.current = brand; pick.current!.multiple = !brand; pick.current!.click() }
  const has = brands.filter((one) => of(one.name)).length
  if (!brands.length) return <div className="ws-sheet gd-page"><Bar title={l.title} say={t.more} back={{ at: ['goods'], label: t.title }} /><Nothing scene="market-stall" title={l.none} line={l.noneLine} /></div>
  return (
    <div className="ws-sheet gd-page gb-page" data-over={over || undefined} aria-busy={busy} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false) }} onDrop={(event) => { event.preventDefault(); setOver(false); void take([...event.dataTransfer.files]) }}>
      <Bar title={l.title} line={l.found.replace('{n}', String(has)).replace('{all}', String(brands.length))} say={t.more} back={{ at: ['goods'], label: t.title }} act={{ label: l.add, icon: <ImagePlus aria-hidden="true" />, run: () => choose(), off: busy }} />
      <input ref={pick} type="file" accept="image/*" hidden onChange={(event) => { const files = [...event.target.files ?? []]; event.target.value = ''; void take(files, meant.current) }} />
      <p className="gb-line">{l.line} <span>{l.drop}</span></p>
      {loose.length ? <section className="gb-loose" aria-label={l.whose}><h2>{l.whose}</h2><ul>{loose.map((one) => <li key={one.id}><span className="gb-face"><img src={one.mark.url} alt="" /></span><small>{one.file}</small><PickOne label={l.brand} value="" onChange={(brand) => settle(one.id, brand)} empty={l.brand} options={names.map((name) => ({ value: name, label: name }))} /><button type="button" className="ws-quiet" onClick={() => settle(one.id)}>{l.leave}</button></li>)}</ul></section> : null}
      <ul className="gb-all">{brands.map(({ name, many }) => { const mark = of(name); return (
        <li key={name} data-has={mark ? '' : undefined}>
          <button type="button" className="gb-tile" disabled={busy} aria-label={(mark ? l.other : l.put).replace('{brand}', name)} onClick={() => choose(name)}>{mark ? <img src={mark.url} alt="" style={{ '--wide': mark.wide } as CSSProperties} /> : <ImagePlus aria-hidden="true" />}</button>
          <b>{name}</b><small>{count(many, l.products)}</small>
          {mark ? <button type="button" className="gb-away" aria-label={l.away.replace('{brand}', name)} title={l.away.replace('{brand}', name)} onClick={() => away(name)}><X aria-hidden="true" /></button> : null}
        </li>) })}</ul>
    </div>
  )
}
