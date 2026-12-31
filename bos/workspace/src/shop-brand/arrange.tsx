// origin: siso build. A brand's front on a bench: what can be changed at the left (`sections.tsx`), and the real shop beside it as a computer or a phone shows it.
import { useState, type ReactNode } from 'react'
import { Monitor, Smartphone } from 'lucide-react'
import type { Lang } from '../base/model.ts'
import type { Front } from './front.ts'
import type { Good } from './good.ts'
import { useSeen } from './move.ts'
import { Age, Dress, Looks, Sections, wordsOf } from './sections.tsx'
import './faces.css'
import './brand.css'
import './tell.css'
import './item.css'

export default function Arrange({ front, lang, change: write, children }: { front: Front; goods: readonly Good[]; lang: Lang; change(front: Front): void; children: ReactNode }) {
  const t = wordsOf(lang), [wide, size] = useState(true), { view, see } = useSeen(), all = { front, lang, ui: lang, write }
  return <div className="ws-shop-arrange" data-wide={wide || undefined}>
    <aside><header><h1>{t.title}</h1></header>
      <section><h2>{t.look}</h2><Looks front={front} ui={lang} onPick={(look) => { const { mode: _, accent: __, ...rest } = front; write({ ...rest, look }) }} /><Dress {...all} /></section>
      <section><Sections {...all} see={see} /></section>
      <section><Age {...all} /></section>
    </aside>
    <div className="ws-shop-view"><div className="ws-shop-two" role="group" aria-label={t.title}><button type="button" aria-pressed={wide} onClick={() => size(true)}><Monitor aria-hidden="true" />{t.computer}</button><button type="button" aria-pressed={!wide} onClick={() => size(false)}><Smartphone aria-hidden="true" />{t.phone}</button></div>
      <div className="ws-shop-frame"><div className="ws-shop-roll" ref={view} tabIndex={0} role="region" aria-label={t.title}>{children}</div></div></div>
  </div>
}
