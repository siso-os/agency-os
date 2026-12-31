// origin: siso build. The business in the frame. A logo that says the name stands there whole and nothing shows it again beside it: in a
// small square it would be a line of dust. Its letters are a drawing, so the name is also there as words, for a screen reader. Any other
// business: its mark and its name.
import type { ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { LogoMark, groundOf, isWord, onFrame } from '@siso-blocks/bos'
import { useHouse } from '../base/box.ts'
import './house-name.css'

export function HouseName({ mark, name }: { mark: ReactNode; name: string }) {
  const house = useHouse(), { logo, look } = house
  if (logo && isWord(logo)) return <><span className="dp-switch-word" aria-hidden="true"><LogoMark of={logo} on={onFrame(groundOf(house), undefined, logo, look)} name="" size={Math.min(26, 132 / logo.wide)} /></span><span className="sr-only">{name}</span></>
  return <><span className="dp-switch-icon" aria-hidden="true">{mark}</span><span className="dp-switch-label">{name}</span></>
}

/** The same size and place as the switcher, from the first frame: when the name came with it, the whole menu jumped aside. */
export function HouseFirst({ mark, name, alone }: { mark: ReactNode; name: string; /** They have one part of the business: there is nothing to switch. */ alone?: boolean }) {
  return <div className="dp-switch-btn"><HouseName mark={mark} name={name} />{alone ? null : <ChevronsUpDown className="dp-switch-chev" aria-hidden="true" />}</div>
}
