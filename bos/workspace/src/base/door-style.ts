// origin: siso build. Per-shop front-door styling config (`house.door` or `own/*/door-art.tsx`).
// Kept generic so each business owns its own sign-in ground, crest, ornament colours, and forgot-password guidance.
import type { Lang } from './kind.ts'

export interface HouseDoor {
  /** Use a light surface and custom tokens on the front door instead of the default dark glass backdrop. */
  look?: 'light'
  /** Same-origin (`/brand/...`) or `https://...` stacked crest/logo shown above the sign-in card. */
  logo?: string
  /** Rendered height in px for the door logo (clamped 40..200, default 128). */
  logoHeight?: number
  /** Custom door canvas colour (`#rrggbb`). */
  canvas?: string
  /** Up to three soft `radial-gradient(...)` backdrop layers. */
  glows?: string[]
  /** Primary button colour on the door (`#rrggbb`). */
  button?: string
  /** Darker button hover/focus colour and link ink on the door (`#rrggbb`). */
  buttonInk?: string
  /** Colour for the shop's optional `own/<id>/door-art.tsx` inline ornament (`#rrggbb`). */
  ornamentColor?: string
  /** Glow colour behind the ornament (`#rrggbb`). */
  ornamentGlow?: string
  /** Opacity of the ornament (`0..1`, default `0.42`). */
  ornamentOpacity?: number
  /** Optional custom forgotten-password guidance line per language. */
  forgot?: Partial<Record<Lang, string>>
}

const HEX = /^#[0-9a-f]{6}$/i
const LOGO_URL = /^(?:https:\/\/[^\s"'<>\\()]+|\/(?!\/)[^\s"'<>\\()]*)$/
const SAFE_GLOW = /^radial-gradient\([a-z0-9\s.,/%()+-]+\)$/i
const DOOR_KEYS = new Set([
  'look',
  'logo',
  'logoHeight',
  'canvas',
  'glows',
  'button',
  'buttonInk',
  'ornamentColor',
  'ornamentGlow',
  'ornamentOpacity',
  'forgot',
])

export function safeDoorLogo(url: string | undefined): string | undefined {
  if (typeof url !== 'string') return undefined
  const clean = url.trim()
  if (!clean || clean.length > 500 || !LOGO_URL.test(clean)) return undefined
  return clean
}

function safeGlow(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const clean = value.trim()
  if (!clean || clean.length > 260 || /[;{}<>\\]|url\(/i.test(clean) || !SAFE_GLOW.test(clean)) return undefined
  return clean
}

export function isDoor(value: unknown): value is HouseDoor {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const door = value as Record<string, unknown>
  if (Object.keys(door).some((key) => !DOOR_KEYS.has(key))) return false
  if (door.look !== undefined && door.look !== 'light') return false
  if (door.logo !== undefined && !safeDoorLogo(typeof door.logo === 'string' ? door.logo : undefined)) return false
  if (door.logoHeight !== undefined && (typeof door.logoHeight !== 'number' || !Number.isFinite(door.logoHeight) || door.logoHeight < 40 || door.logoHeight > 200)) return false
  for (const key of ['canvas', 'button', 'buttonInk', 'ornamentColor', 'ornamentGlow'] as const) {
    if (door[key] !== undefined && (typeof door[key] !== 'string' || !HEX.test(door[key]))) return false
  }
  if (door.glows !== undefined && (!Array.isArray(door.glows) || door.glows.length > 3 || !door.glows.every((g) => !!safeGlow(g)))) return false
  if (door.ornamentOpacity !== undefined && (typeof door.ornamentOpacity !== 'number' || !Number.isFinite(door.ornamentOpacity) || door.ornamentOpacity < 0 || door.ornamentOpacity > 1)) return false
  if (door.forgot !== undefined) {
    if (!door.forgot || typeof door.forgot !== 'object' || Array.isArray(door.forgot)) return false
    for (const [lang, text] of Object.entries(door.forgot)) {
      if ((lang !== 'en' && lang !== 'vi') || typeof text !== 'string' || !text.trim() || text.length > 240) return false
    }
  }
  return true
}

export function mergeDoor(base?: HouseDoor, override?: HouseDoor): HouseDoor | undefined {
  if (!base && !override) return undefined
  const merged: HouseDoor = { ...base, ...override }
  if (base?.forgot || override?.forgot) merged.forgot = { ...base?.forgot, ...override?.forgot }
  return isDoor(merged) ? merged : (override && isDoor(override) ? override : (base && isDoor(base) ? base : undefined))
}

export function doorCssVars(door: HouseDoor | undefined): Record<string, string> {
  if (!door) return {}
  const vars: Record<string, string> = {}
  const glows = (door.glows ?? []).map(safeGlow).filter((one): one is string => !!one)
  if (door.canvas && HEX.test(door.canvas)) vars['--door-canvas'] = door.canvas
  if (glows.length) vars['--door-glows'] = glows.join(', ')
  if (door.button && HEX.test(door.button)) vars['--door-button'] = door.button
  if (door.buttonInk && HEX.test(door.buttonInk)) vars['--door-button-ink'] = door.buttonInk
  if (door.ornamentColor && HEX.test(door.ornamentColor)) vars['--door-spark'] = door.ornamentColor
  if (door.ornamentGlow && HEX.test(door.ornamentGlow)) vars['--door-spark-light'] = door.ornamentGlow
  if (typeof door.ornamentOpacity === 'number' && Number.isFinite(door.ornamentOpacity)) {
    vars['--door-drum-opacity'] = String(Math.min(1, Math.max(0, door.ornamentOpacity)))
  }
  return vars
}
