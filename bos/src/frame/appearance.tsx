// uihub: siso:bos-appearance
// How this person wants their screen: light or dark, the side nav soft or deep, and which look. Every choice is drawn as a
// small screen in its own colours and takes effect at once, so there is nothing to save and nothing to imagine.
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { useLocale } from '@siso-blocks/ui'
import { LOOKS, MODES, SHUTS, SIDES, type Look, type Mode, type Shut, type Side } from './looks.ts'
import './appearance.css'

export interface AppearanceProps {
  mode: Mode
  onMode: (mode: Mode) => void
  side: Side
  onSide: (side: Side) => void
  /** What is left of the side nav when it is shut: its icons, or nothing until the pointer meets the edge. */
  shut?: Shut
  onShut?: (shut: Shut) => void
  look: Look
  /** Leave it out where the business has one look for everybody. */
  onLook?: (look: Look) => void
  className?: string
}
const WORDS = {
  en: { mode: 'Light or dark', side: 'Side bar', look: 'Look', modes: { system: 'Like my device', light: 'Light', dark: 'Dark' }, sides: { soft: 'Soft', deep: 'Deep' }, shut: 'Side bar when shut', shuts: { icons: 'Icons stay', away: 'Gone until you point at the edge' },
    looks: { harbour: 'Harbour', sky: 'Sky', tide: 'Tide', lagoon: 'Lagoon', moss: 'Moss', olive: 'Olive', brass: 'Brass', clay: 'Clay', claret: 'Claret', rose: 'Rose', plum: 'Plum', ink: 'Ink', iris: 'Iris' } },
  vi: { mode: 'Sáng hay tối', side: 'Thanh bên', look: 'Màu', modes: { system: 'Theo máy', light: 'Sáng', dark: 'Tối' }, sides: { soft: 'Nhạt', deep: 'Đậm' }, shut: 'Khi thu thanh bên', shuts: { icons: 'Còn biểu tượng', away: 'Ẩn hẳn, đưa chuột vào mép để mở' },
    looks: { harbour: 'Cảng', sky: 'Trời', tide: 'Triều', lagoon: 'Vịnh', moss: 'Rêu', olive: 'Ô liu', brass: 'Đồng thau', clay: 'Đất nung', claret: 'Vang đỏ', rose: 'Hồng', plum: 'Mận', ink: 'Mực', iris: 'Diên vĩ' } },
}

/** A screen the size of a stamp: a nav, a card and a button in the colours it stands for. */
function Small({ look, mode, side, shut }: { look: Look; mode?: Mode; side: Side; shut?: Shut }) {
  return <span className="bos-small" data-look={look} data-look-mode={mode} data-small-side={side} data-small-shut={shut} aria-hidden="true"><i /><span><b /><em /><em /></span></span>
}
function Choice({ name, title, on, onPick, children }: { name: string; title: string; on: boolean; onPick: () => void; children: ReactNode }) {
  return <button type="button" role="radio" aria-checked={on} className="bos-look" data-choice={name} onClick={onPick}>{children}<span className="bos-look-name">{on ? <Check aria-hidden="true" /> : null}{title}</span></button>
}
export function Appearance({ mode, onMode, side, onSide, shut, onShut, look, onLook, className }: AppearanceProps) {
  const words = WORDS[useLocale() === 'vi' ? 'vi' : 'en']
  return (
    <div className={['bos-appearance', className].filter(Boolean).join(' ')}>
      <fieldset role="radiogroup" aria-label={words.mode}><legend>{words.mode}</legend><div className="bos-look-row">
        {MODES.map((one) => <Choice key={one} name={one} title={words.modes[one]} on={one === mode} onPick={() => onMode(one)}>{one === 'system'
          ? <span className="bos-small-both"><Small look={look} mode="light" side={side} /><Small look={look} mode="dark" side={side} /></span> : <Small look={look} mode={one} side={side} />}</Choice>)}
      </div></fieldset>
      <fieldset role="radiogroup" aria-label={words.side}><legend>{words.side}</legend><div className="bos-look-row">
        {SIDES.map((one) => <Choice key={one} name={one} title={words.sides[one]} on={one === side} onPick={() => onSide(one)}><Small look={look} side={one} /></Choice>)}
      </div></fieldset>
      {onShut ? <fieldset role="radiogroup" aria-label={words.shut}><legend>{words.shut}</legend><div className="bos-look-row">
        {SHUTS.map((one) => <Choice key={one} name={one} title={words.shuts[one]} on={one === (shut ?? 'icons')} onPick={() => onShut(one)}><Small look={look} side={side} shut={one} /></Choice>)}
      </div></fieldset> : null}
      {onLook ? <fieldset role="radiogroup" aria-label={words.look}><legend>{words.look}</legend><div className="bos-look-row" data-many="">
        {LOOKS.map((one) => <Choice key={one} name={one} title={words.looks[one]} on={one === look} onPick={() => onLook(one)}><Small look={one} side={side} /></Choice>)}
      </div></fieldset> : null}
    </div>
  )
}
