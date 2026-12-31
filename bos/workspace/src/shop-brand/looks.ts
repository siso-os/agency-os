// origin: three shops we built, one look each: a gallery of large pictures, a loud one with flat colour, a night one with light in it. A look is
// colours and letters and nothing else, so every section stands in every look. The colours are the brand's own, never the workspace's.
export type LookId = 'gallery' | 'loud' | 'neon'
export type Mode = 'light' | 'dark'
/** Every colour a shop has. `ink`, `mute` and `mark` are read on `paper`, `soft` and `card`; each `on…` is read on the colour of its name. */
export interface Colours { ink: string; paper: string; soft: string; card: string; tile: string; mute: string; line: string; edge: string; /** What is dark in every look: the ground of a big picture. */ night: string; accent: string; onAccent: string; /** The accent as letters. */ mark: string; pop: string; onPop: string; main: string; onMain: string; panel: string; onPanel: string; lamp: string; star: string; bad: string }
export interface Look { id: LookId; name: Record<'en' | 'vi', string>; what: Record<'en' | 'vi', string>; mode: Mode; light: Colours; dark: Colours; letters: Record<string, string> }

export const LOOKS: Record<LookId, Look> = {
  gallery: {
    id: 'gallery', name: { en: 'Gallery', vi: 'Phòng tranh' }, what: { en: 'Large pictures, few words', vi: 'Hình lớn, ít chữ' }, mode: 'dark',
    dark: { ink: '#faf9f6', paper: '#00030a', soft: '#0a0b0f', card: '#0a0b0f', tile: '#0d0e14', mute: '#b9b8be', line: '#ffffff1f', edge: '#ffffff47', night: '#00030a', accent: '#ff6a1a', onAccent: '#1a0a02', mark: '#ffc07a', pop: '#ffc07a', onPop: '#1f1206', main: '#faf9f6', onMain: '#00030a', panel: '#16110d', onPanel: '#faf9f6', lamp: '#ffc07a', star: '#ffc07a', bad: '#ff9c8f' },
    light: { ink: '#0d0e0f', paper: '#ffffff', soft: '#f6f5f2', card: '#ffffff', tile: '#eceae6', mute: '#5f5c56', line: '#dcd9d3', edge: '#a9a59d', night: '#0a0b0c', accent: '#c43e08', onAccent: '#ffffff', mark: '#b43807', pop: '#ffd9b0', onPop: '#2b1503', main: '#0d0e0f', onMain: '#ffffff', panel: '#1b1613', onPanel: '#ffffff', lamp: '#ffb46b', star: '#b8620a', bad: '#b3261e' },
    letters: { face: "'Be Vietnam Pro', system-ui, sans-serif", display: "'Be Vietnam Pro', system-ui, sans-serif", heavy: '600', case: 'none', track: '-.04em', lead: '.98', round: '12px', wide: '12px', button: '12px', gut: 'clamp(16px, 2.2cqi, 32px)', gap: '2px', size: '1' },
  },
  loud: {
    id: 'loud', name: { en: 'Loud', vi: 'Nổi bật' }, what: { en: 'Flat colour and heavy letters', vi: 'Màu phẳng, chữ đậm' }, mode: 'light',
    light: { ink: '#0b0d0e', paper: '#ffffff', soft: '#f6f7f5', card: '#ffffff', tile: '#eceeea', mute: '#5f6671', line: '#e4e7e2', edge: '#aeb4ab', night: '#0b0d0e', accent: '#4fc81e', onAccent: '#0c2b04', mark: '#2b7d0b', pop: '#c1ff72', onPop: '#0b0d0e', main: '#0b0d0e', onMain: '#ffffff', panel: '#0168b3', onPanel: '#ffffff', lamp: '#c1ff72', star: '#bd7a00', bad: '#b3261e' },
    dark: { ink: '#f7f9f5', paper: '#0b0d0e', soft: '#121517', card: '#15191b', tile: '#1b2025', mute: '#afb7c0', line: '#23282d', edge: '#4a525a', night: '#0b0d0e', accent: '#4fc81e', onAccent: '#0c2b04', mark: '#8be35f', pop: '#c1ff72', onPop: '#0b0d0e', main: '#f7f9f5', onMain: '#0b0d0e', panel: '#0168b3', onPanel: '#ffffff', lamp: '#c1ff72', star: '#f5b944', bad: '#ff8f85' },
    letters: { face: "'Be Vietnam Pro', system-ui, sans-serif", display: "'Be Vietnam Pro', system-ui, sans-serif", heavy: '900', case: 'uppercase', track: '-.05em', lead: '.95', round: '14px', wide: '26px', button: '999px', gut: 'max(24px, calc((100cqi - 1192px) / 2))', gap: '24px', size: '.74' },
  },
  neon: {
    id: 'neon', name: { en: 'Neon', vi: 'Đèn đêm' }, what: { en: 'Night, soft cards and one warm light', vi: 'Đêm, thẻ bo mềm và một ánh ấm' }, mode: 'dark',
    dark: { ink: '#f4f2fb', paper: '#0a0a12', soft: '#0f0f1a', card: '#151522', tile: '#1b1b2b', mute: '#aeacc0', line: '#26263a', edge: '#4c4b68', night: '#05060d', accent: '#4a75b6', onAccent: '#ffffff', mark: '#ff7f8e', pop: '#ff7f8e', onPop: '#1f0509', main: '#446fae', onMain: '#ffffff', panel: '#1b2440', onPanel: '#f4f2fb', lamp: '#ff7f8e', star: '#e2a93a', bad: '#ff9c8f' },
    light: { ink: '#1a2422', paper: '#f7f2eb', soft: '#f3ece2', card: '#ffffff', tile: '#ece3d8', mute: '#57615d', line: '#ddd6ca', edge: '#a79d8d', night: '#040a07', accent: '#446fae', onAccent: '#ffffff', mark: '#365f9c', pop: '#ff7f8e', onPop: '#1f0509', main: '#446fae', onMain: '#ffffff', panel: '#3f69a6', onPanel: '#ffffff', lamp: '#ff7f8e', star: '#96650f', bad: '#b3261e' },
    letters: { face: "'Be Vietnam Pro', system-ui, sans-serif", display: "'Bricolage Grotesque Variable', 'Be Vietnam Pro', system-ui, sans-serif", heavy: '680', case: 'none', track: '-.03em', lead: '1.06', round: '20px', wide: '26px', button: '999px', gut: 'max(20px, calc((100cqi - 1216px) / 2))', gap: '16px', size: '.58' },
  },
}
export const LOOK_IDS = Object.keys(LOOKS) as LookId[]

const part = (hex: string, n: number) => { const v = Number.parseInt(hex.slice(1 + n * 2, 3 + n * 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
const light = (hex: string) => .2126 * part(hex, 0) + .7152 * part(hex, 1) + .0722 * part(hex, 2)
/** How well one colour reads on another: 4.5 is enough for text. */
export const reads = (a: string, z: string) => { const [low, high] = [light(a), light(z)].sort((x, y) => x - y) as [number, number]; return (high + .05) / (low + .05) }
export const isColour = (one: string | undefined): one is string => /^#[\da-f]{6}$/i.test(one ?? '')
const mix = (a: string, z: string, by: number) => `#${[0, 1, 2].map((n) => Math.round(Number.parseInt(a.slice(1 + n * 2, 3 + n * 2), 16) * (1 - by) + Number.parseInt(z.slice(1 + n * 2, 3 + n * 2), 16) * by).toString(16).padStart(2, '0')).join('')}`
/** A colour as letters on a ground: as it is where it reads, else darker or lighter until it does. */
export function readable(colour: string, on: string): string { const to = light(on) > .18 ? '#000000' : '#ffffff'; for (let by = 0; by <= 1; by += .06) { const one = mix(colour, to, by); if (reads(one, on) >= 4.5) return one } return to }
/** Letters on a colour of any kind: dark or light, whichever reads better, with a breath of the colour in it. */
export const onto = (colour: string) => readable(mix(colour, reads('#000000', colour) > reads('#ffffff', colour) ? '#000000' : '#ffffff', .82), colour)

export function coloursOf(look: LookId, mode?: Mode, accent?: string): Colours {
  const one = LOOKS[look] ?? LOOKS.loud, base = one[mode ?? one.mode]
  return isColour(accent) ? { ...base, accent, onAccent: onto(accent), mark: [base.paper, base.soft, base.card].reduce(readable, accent) } : base
}
/** A look as it is written onto the page. */
export function dress(look: LookId, mode?: Mode, accent?: string): Record<`--br-${string}`, string> {
  const one = LOOKS[look] ?? LOOKS.loud
  return Object.fromEntries([...Object.entries(coloursOf(look, mode, accent)).map(([name, value]) => [name.replace(/[A-Z]/g, (up) => `-${up.toLowerCase()}`), value]), ...Object.entries(one.letters)].map(([name, value]) => [`--br-${name}`, value]))
}
/** Letters on a colour that is not the look's own: the ground of a picture. */
export const over = (ground: string | undefined, accent: string): Record<`--br-${string}`, string> => (isColour(ground) ? { '--br-ground': ground, '--br-ink': onto(ground), '--br-mark': readable(accent, ground), '--br-main': onto(ground), '--br-on-main': ground } : {})
/** One thing's own colour, for its card and its page. */
export const tinted = (tint: string | undefined, ground: string): Record<`--br-${string}`, string> => (isColour(tint) ? { '--br-accent': tint, '--br-on-accent': onto(tint), '--br-mark': readable(tint, ground) } : {})
