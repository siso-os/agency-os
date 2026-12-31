// origin: siso build. House-coloured 3D icons, sale gift group, and silk backgrounds bundled with the web shop template.
// Blue areas are swapped at render time to `--sys-action` by `#bos-glaze` (same matrix as `bos/src/marks/ceramic.ts`); cream and gold stay untouched.

export const SHOP_ICON_NAMES = [
  'truck', 'shield', 'back', 'card', 'help', 'chat', 'pin', 'store', 'cart',
  'gift', 'clock', 'phone', 'paper', 'new', 'bag', 'tag', 'award', 'measure',
] as const
export type ShopIconName = (typeof SHOP_ICON_NAMES)[number]

export interface ResponsiveMark {
  src: string
  srcSet: string
  width: number
  height: number
}

/** The server writes the shop's pages, and a build for a server leaves `new URL(…, import.meta.url)` as a path on its own disk. These are the addresses the browser's build gives the same files. */
const FILES = import.meta.glob<string>('./*.webp', { eager: true, query: '?url&no-inline', import: 'default' })
const file = (name: string): string => { const at = FILES[`./${name}.webp`]; if (!at) throw new Error(`no picture called ${name}`); return at }

const pair = (name: string, smallW: number, largeW: number, width: number, height: number): ResponsiveMark => {
  const small = file(`${name}-${smallW}`)
  const large = file(`${name}-${largeW}`)
  return { src: large, srcSet: `${small} ${smallW}w, ${large} ${largeW}w`, width, height }
}

export const SHOP_ICONS: Readonly<Record<ShopIconName, ResponsiveMark>> = {
  truck: pair('truck', 64, 128, 128, 128),
  shield: pair('shield', 64, 128, 128, 128),
  back: pair('back', 64, 128, 128, 128),
  card: pair('card', 64, 128, 128, 128),
  help: pair('help', 64, 128, 128, 128),
  chat: pair('chat', 64, 128, 128, 128),
  pin: pair('pin', 64, 128, 128, 128),
  store: pair('store', 64, 128, 128, 128),
  cart: pair('cart', 64, 128, 128, 128),
  gift: pair('gift', 64, 128, 128, 128),
  clock: pair('clock', 64, 128, 128, 128),
  phone: pair('phone', 64, 128, 128, 128),
  paper: pair('paper', 64, 128, 128, 128),
  new: pair('new', 64, 128, 128, 128),
  bag: pair('bag', 64, 128, 128, 128),
  tag: pair('tag', 64, 128, 128, 128),
  award: pair('award', 64, 128, 128, 128),
  measure: pair('measure', 64, 128, 128, 128),
}

export const SHOP_SALE: ResponsiveMark = pair('sale', 640, 1200, 1200, 720)

export const SHOP_SILKS = {
  footer: pair('footer-silk', 960, 1920, 1920, 1100),
  band: pair('band-silk', 720, 1440, 1440, 375),
} as const

/** Same SVG colour-swap filter as `bos/src/marks/ceramic.ts` (`#bos-glaze`). Inlined by the SSR shop page so no workspace JS is needed. */
export const GLAZE_FILTER_ID = 'bos-glaze'
export const GLAZE_URL = `url(#${GLAZE_FILTER_ID})`
export const GLAZE_FILTER_INNER = `<filter id="${GLAZE_FILTER_ID}" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"><feColorMatrix in="SourceGraphic" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -10 0 10 0 -.3" result="blue"/><feComposite in="blue" in2="SourceAlpha" operator="in" result="where"/><feColorMatrix in="SourceGraphic" values=".47 1.58 .16 0 .34 .47 1.58 .16 0 .34 .47 1.58 .16 0 .34 0 0 0 1 0" result="shade"/><feFlood style="flood-color: var(--sys-action)"/><feBlend mode="multiply" in2="shade" result="paint"/><feComposite in="paint" in2="where" operator="in" result="coat"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="coat"/></feMerge></filter>`
