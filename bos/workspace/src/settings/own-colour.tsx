// origin: siso build. A business's own colours, side by side: those found in its logo or on its website, and any other. While one is
// chosen the page round it wears it already (`onTry`); let go of, it is picked.
import { useState, type CSSProperties, type MouseEvent } from 'react'
import { Palette, X } from 'lucide-react'
import { ColourPicker, colourOf, hexOf } from '@siso-blocks/bos'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import './look.css'

const useT = words({ found: 'Found', own: 'Your own colour', second: 'Second colour', none: 'Do without a second colour' }, { found: 'Tìm thấy', own: 'Màu của riêng bạn', second: 'Màu thứ hai', none: 'Không dùng màu thứ hai' })
export function OwnColour({ look, found, onTry, onPick }: { look: string; found: string[]; onTry: (hex: string) => void; onPick: (hex: string, event?: MouseEvent) => void }) {
  const t = useT(), [draft, setDraft] = useState<string | null>(null), now = draft ?? look, own = hexOf(now), all = [...new Set([...found, ...(own ? [own] : [])])].slice(0, 6)
  const keep = () => { if (draft) { onPick(draft); setDraft(null) } }
  return (
    <div className="ws-yours-own">
      {all.map((hex) => <button key={hex} type="button" style={{ '--one': hex } as CSSProperties} aria-label={`${found.includes(hex) ? t.found : t.own} ${hex}`} title={hex} aria-pressed={now === hex} onClick={(event) => { setDraft(null); onPick(hex, event) }} />)}
      <Pop label={t.own} className="ws-yours-pop" trigger={<button type="button" className="ws-yours-any" aria-label={t.own} title={t.own}><Palette aria-hidden="true" />{all.length ? null : <span>{t.own}</span>}</button>}>
        <div onPointerUp={keep} onKeyUp={keep} onBlur={keep}><ColourPicker label={t.own} value={own ?? colourOf(now)} swatches={found} onChange={(said) => { const hex = hexOf(said); if (hex) { setDraft(hex); onTry(hex) } }} /></div>
      </Pop>
    </div>
  )
}
/** The other colour of a business that has two: the second line of a chart, the second tone of an icon. */
export function SecondColour({ second, found, onTry, onPick }: { second?: string; found: string[]; onTry?: (hex: string) => void; onPick: (hex: string | undefined, event?: MouseEvent) => void }) {
  const t = useT(), [draft, setDraft] = useState<string | null>(null), now = draft ?? second, all = [...new Set([...found.slice(0, 2), ...(now ? [now] : [])])], keep = () => { if (draft) { onPick(draft); setDraft(null) } }
  return (
    <div className="ws-yours-two">
      <span>{t.second}</span>
      {all.map((hex) => <button key={hex} type="button" style={{ '--one': hex } as CSSProperties} aria-label={`${t.second} ${hex}`} title={hex} aria-pressed={now === hex} onClick={(event) => { setDraft(null); onPick(hex, event) }} />)}
      {second ? <button type="button" className="ws-quiet" aria-label={t.none} title={t.none} onClick={(event) => { setDraft(null); onPick(undefined, event) }}><X aria-hidden="true" /></button> : null}
      <Pop label={t.second} className="ws-yours-pop" trigger={<button type="button" className="ws-yours-any" aria-label={t.second} title={t.second}><Palette aria-hidden="true" /></button>}>
        <div onPointerUp={keep} onKeyUp={keep} onBlur={keep}><ColourPicker label={t.second} value={now ?? '#f2b705'} swatches={found} onChange={(said) => { const hex = hexOf(said); if (hex) { setDraft(hex); onTry?.(hex) } }} /></div>
      </Pop>
    </div>
  )
}
