// origin: siso build. The bar over a page, in the frame that has one: where the page's name goes, and its buttons.
import type { House } from './model.ts'
import { createContext } from 'react'

export interface Bar { everywhere?:()=>void; name: HTMLElement | null; does: HTMLElement | null; /** A phone: the buttons stay on the page, under the bar. */ low: boolean; /** The bar has a way back of its own. */ back?: boolean }
export const BarContext = createContext<Bar | null>(null)

export const isBase = (house: House) => (house.frame ?? 'night') === 'night' && house.letters !== 'bookish'
