// origin: siso build. Three made-up websites, for whoever looks around without one at hand. They are read like any other: a page, its
// styles, its logo and its pictures.
import { GROUNDS } from '@siso-blocks/bos'
import type { Reached } from '../base/model.ts'

export interface Sample { host: string; name: string; colour: string; logo: string; page: string }
const photo = (name: string) => GROUNDS.find((one) => one.name === name)!.url
const page = (name: string, line: string, colour: string, letters: string, logo: string, pictures: string[], words: string, foot: string) => `<!doctype html><html><head><title>${name}</title><meta property="og:site_name" content="${name}"><meta name="description" content="${line}"><meta name="theme-color" content="${colour}"><meta name="twitter:card" content="summary_large_image"><meta property="og:image" content="${photo(pictures[0]!)}"><style>:root{--brand:${colour}}h1,h2{font-family:${letters}}a.button{background:var(--brand)}</style></head><body><header><a class="logo" href="/">${logo}</a></header><h1>${line}</h1><p>${words}</p>${pictures.map((one) => `<img src="${photo(one)}" width="1600" height="900" alt="">`).join('')}<footer>${foot}</footer></body></html>`
const draw = (inside: string) => `<svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${inside}</svg>`

const FISH = draw('<circle cx="48" cy="48" r="46" fill="#0b4f5c"/><path d="M18 50c10-15 30-19 45-6l13-11c-3 9-3 21 0 30L63 52c-15 14-35 12-45-2z" fill="#fff"/><circle cx="33" cy="46" r="3.6" fill="#0b4f5c"/><path d="M14 71c9-6 16-6 23 0s14 6 22 0 15-6 23 0" fill="none" stroke="#ff7a59" stroke-width="6" stroke-linecap="round"/>')
const WHEELS = draw('<path d="M8 54a40 40 0 0 1 80 0z" fill="#f2a900"/><circle cx="27" cy="66" r="19" fill="none" stroke="#1d1b18" stroke-width="8"/><circle cx="69" cy="66" r="19" fill="none" stroke="#1d1b18" stroke-width="8"/><path d="M27 66 42 38h22l5 28M42 38l12 28 10-28" fill="none" stroke="#1d1b18" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>')
const LEAF = draw('<path d="M48 6 88 40v44a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V40z" fill="#1c7c4a"/><path d="M48 82V48" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M48 58c-16 1-24-7-24-22 15 0 24 7 24 22z" fill="#fff"/><path d="M48 50c0-14 8-21 23-21 0 14-8 21-23 21z" fill="#ffc9b8"/>')

export const SAMPLES: Sample[] = [
  { host: 'harbourandsalt.example', name: 'Harbour & Salt', colour: '#0b4f5c', logo: FISH, page: page('Harbour & Salt', 'Whatever came in this morning, on your plate tonight', '#0b4f5c', '"Playfair Display", serif', FISH, ['long table', 'harbour', 'kitchen pass'], 'A small seafood restaurant by the water. Book a table, or the long table for a private party. Our kitchen buys its fish from four boats, and the dishes change with them. Bar open late.', 'Example Quay <a href="tel:+12025550110">+1 202 555 0110</a> <a href="mailto:hello1@example.com">hello1@example.com</a>') },
  { host: 'brightsidecycles.example', name: 'Brightside Cycles', colour: '#f2a900', logo: WHEELS, page: page('Brightside Cycles', 'Bikes mended while you drink a coffee', '#f2a900', '"Poppins", sans-serif', WHEELS, ['bike workshop', 'mountain road', 'parts shelf'], 'Bicycle repair and cargo bike hire. Bring your bike in, we mend any bicycle that rolls. Rent a cargo bike by the day, or book a service before the season.', 'Example Mill <a href="tel:+12025550111">+1 202 555 0111</a> <a href="mailto:hello2@example.com">hello2@example.com</a>') },
  { host: 'nhaxanh.example', name: 'Nhà Xanh', colour: '#1c7c4a', logo: LEAF, page: page('Nhà Xanh', 'Cây khoẻ cho nhà nhỏ', '#1c7c4a', '"Nunito", sans-serif', LEAF, ['plant nursery', 'fields and river', 'terrazzo and brass'], 'Plant nursery and garden shop. Vườn ươm cây cảnh, chậu và đất trồng. Chúng tôi giao cây tận nhà và chăm cây cho văn phòng. Plants, pots, garden care.', 'Vườn Ví Dụ <a href="tel:+12025550112">+1 202 555 0112</a> <a href="mailto:hello3@example.com">hello3@example.com</a>') },
]
const hostOf = (address: string) => address.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]!.toLowerCase()
export const isSample = (address: string) => SAMPLES.some((one) => one.host === hostOf(address)) || GROUNDS.some((one) => one.url === address)
export async function reachSample(address: string): Promise<Reached> {
  const one = SAMPLES.find((each) => each.host === hostOf(address))
  if (one) return { blob: new Blob([one.page], { type: 'text/html' }), type: 'text/html; charset=utf-8', at: `https://${one.host}/` }
  const blob = await (await fetch(address)).blob(); return { blob, type: blob.type, at: address }
}
