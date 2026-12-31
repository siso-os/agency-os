// origin: siso build. Language, money, time and the look, from the house's own settings.
import { configureRegion, dressFaces, setLocale } from '@siso-blocks/ui'
import { AGENCY_ICON, actOf, dressPage, faceDress, frameOf, hexFrom, lookFor, squareOf, unnamed, wearLook, wearMode } from '@siso-blocks/bos'
import { dressApp } from './base/app.ts'
import { clock } from './base/words.ts'
import type { House } from './base/model.ts'

let movesAsked = false
function loadMoves() {
  if (movesAsked || typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  movesAsked = true
  const go = () => { void import('@siso-blocks/bos/icon-moves.css').catch(() => { movesAsked = false }) }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 2_500 })
  else queueMicrotask(go)
}

function syncSounds(on: boolean) {
  if (!on && !soundsAsked) return
  soundsAsked = true
  void import('@siso-blocks/bos/sounds').then((m) => m.setSoundsEnabled(on)).catch(() => { soundsAsked = false })
}
let soundsAsked = false

/** `ours`: whose name is one of the business's own people's. They wear its shirt where the faces wear its colours. */
export function wear(house: House, served = false, ours?: (name: string) => boolean) {
  const look = lookFor(house.look) ?? 'harbour'
  setLocale(house.lang); configureRegion({ currency: house.currency, timeZone: house.zone })
  document.documentElement.lang = house.lang; document.title = house.name
  // Where an hour is written "11:48 AM", every column of hours is as wide as that needs (workspace.css, --ws-hour-*).
  document.documentElement.toggleAttribute('data-am-pm', /[AP]M$/.test(clock(0)))
  dressPage(`ws-${house.name}`, look, house.letters, house); wearLook(look, house.letters, house)
  dressFaces(faceDress(house, ours))
  wearMode(house.mode); onTab(house, look); document.documentElement.dataset.icons = house.icons ?? 'tone'
  if (house.iconsMove !== false) { document.documentElement.dataset.iconMoves = ''; loadMoves() } else delete document.documentElement.dataset.iconMoves
  syncSounds(house.sounds === true)
  dressApp(house, frameOf(look, house.frame, house.mode === 'dark' || (house.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)), served)
}
/** The small picture on the browser's own tab: the logo when it is one that fits, else the first letter on the business's colour. */
function onTab({ name, logo }: House, look: string) {
  const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]') ?? document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' })), { fill, on } = actOf(look), letter = [...name.trim()][0]?.toUpperCase() ?? ''
  const drawn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="17" fill="${hexFrom(fill)}"/><text x="32" y="45" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="36" fill="${hexFrom(on)}">${letter.replace(/[<&]/g, '')}</text></svg>`
  const next = squareOf(logo)?.tab ?? squareOf(logo)?.url ?? (unnamed({ name, logo }) ? AGENCY_ICON : `data:image/svg+xml,${encodeURIComponent(drawn)}`)
  if (icon.getAttribute('href') !== next) icon.href = next
}
