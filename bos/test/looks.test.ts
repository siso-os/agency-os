// Words on every ground, in every look, light and dark: 4.5:1 for text, 7:1 on the deep side nav. Worked out from looks.css
// itself (calc, light-dark, oklch to sRGB), so a new look or a changed number is judged before anyone sees it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FRAMES, LOOKS, type Frame } from '../src/frame/looks.ts'
import { hexFrom, hexOf, lchOf, lookFor, ownLook, worn, wornTag } from '../src/frame/own-look.ts'

const css = readFileSync(new URL('../src/frame/looks.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const lovedCss = readFileSync(new URL('../src/loved/loved.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const declared = (block: string) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()])) as Record<string, string>
const roles = declared(css.match(/\n {2}\[data-look\] \{\n([\s\S]*?)\n {2}\}/)![1]!)
const irisRoles = declared(css.match(/:is\(\[data-look='iris'\]\) \{([\s\S]*?)\n {2}\}/)![1]!)
const frameDecls = {
  night: declared(lovedCss.match(/\.bos-notch \{([^}]*)\}/)![1]!),
  pale: declared(lovedCss.match(/\.bos-notch\[data-frame='pale'\] \{([^}]*)\}/)![1]!),
  colour: declared(lovedCss.match(/\.bos-notch\[data-frame='colour'\] \{([^}]*)\}/)![1]!),
  colourOut: declared(lovedCss.match(/\.bos-notch\[data-frame='colour'\] > :is\([^{]*\{([^}]*)\}/)![1]!),
}
const own = (look: string) => look.startsWith('#') ? ownLook(look) : declared(css.match(new RegExp(`\\[data-look='${look}'\\] \\{([^}]*)\\}`))![1]!)

/** The parts of `a(b, c)` split at its own commas. */
const parts = (inside: string) => { const out = ['']; let deep = 0; for (const ch of inside) { if (ch === '(') deep++; if (ch === ')') deep--; if (ch === ',' && !deep) out.push(''); else out[out.length - 1] += ch } return out.map((one) => one.trim()) }
/** Replaces the innermost call of `name(...)`, over and over, with what `turn` makes of its inside. */
const calls = (text: string, name: string, turn: (inside: string) => string): string => {
  for (let at = text.lastIndexOf(`${name}(`); at >= 0; at = text.lastIndexOf(`${name}(`)) {
    let end = at + name.length + 1
    for (let deep = 1; deep; end++) deep += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0
    text = text.slice(0, at) + turn(text.slice(at + name.length + 1, end - 1)) + text.slice(end)
  }
  return text
}
const sum = (inside: string) => { if (!/^[\d\s.+*/()-]+$/.test(inside)) throw new Error(`not a sum: ${inside}`); return String(new Function(`return (${inside})`)()) }

const hexLinear = (hex: string): [number, number, number] => {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
  return [1, 3, 5].map((at) => { const v = parseInt(full.slice(at, at + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as [number, number, number]
}
const linToLab = ([r, g, b]: [number, number, number]): [number, number, number] => {
  const [l, m, s] = [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(Math.cbrt) as [number, number, number]
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
}
const parseRgb = (text: string): [number, number, number] => {
  const clean = text.trim()
  if (clean.startsWith('#')) return hexLinear(clean)
  const [l, c, h] = clean.match(/^oklch\(([^/)]+)\)$/)![1]!.trim().split(/\s+/).map(Number) as [number, number, number]
  if (![l, c, h].every(Number.isFinite)) throw new Error(`no colour: ${clean}`)
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180)
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((n) => n ** 3) as [number, number, number]
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S].map((n) => Math.min(1, Math.max(0, n))) as [number, number, number]
}
function resolveExpr(vars: Record<string, string>, expr: string, side: 0 | 1): [number, number, number] {
  let text = expr
  for (let pass = 0; pass < 6; pass++) {
    const prev = text
    text = calls(text, 'var', (inside) => { const [name = '', other = ''] = parts(inside); return vars[name] && vars[name] !== 'initial' ? vars[name]! : other })
    text = calls(text, 'light-dark', (inside) => parts(inside)[side]!)
    text = calls(text, 'calc', sum)
    if (text === prev) break
  }
  text = calls(text, 'color-mix', (inside) => {
    const [, c1 = '', c2 = ''] = parts(inside)
    const split = (p: string): [string, number | null] => { const m = p.match(/^(.+?)\s+([\d.]+)%$/); return m ? [m[1]!.trim(), Number(m[2]) / 100] : [p.trim(), null] }
    let [aExpr, aPct] = split(c1), [bExpr, bPct] = split(c2)
    if (aPct == null && bPct == null) { aPct = 0.5; bPct = 0.5 } else if (aPct == null) aPct = 1 - bPct!; else if (bPct == null) bPct = 1 - aPct
    const aLab = linToLab(parseRgb(aExpr)), bLab = linToLab(parseRgb(bExpr))
    const mix = [0, 1, 2].map((i) => aLab[i]! * aPct! + bLab[i]! * bPct!) as [number, number, number]
    return `oklch(${mix[0]} ${Math.hypot(mix[1], mix[2])} ${((Math.atan2(mix[2], mix[1]) * 180) / Math.PI + 360) % 360})`
  })
  return parseRgb(text)
}
const varsOf = (look: string, overrides = false): Record<string, string> => ({ ...roles, ...own(look), ...(overrides && look === 'iris' ? irisRoles : {}) })
function colour(look: string, role: string, side: 0 | 1, overrides = false): [number, number, number] {
  return resolveExpr(varsOf(look, overrides), `var(${role})`, side)
}
const light = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const ratioOf = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
const contrast = (look: string, words: string, ground: string, wordSide: 0 | 1, groundSide = wordSide) => ratioOf(colour(look, words, wordSide), colour(look, ground, groundSide))

const TEXT: [string, string[]][] = [
  ['--ref-ink', ['--ref-bg', '--ref-panel', '--ref-sunk', '--sys-surface-hover', '--ref-accent-soft']],
  ['--ref-soft', ['--ref-bg', '--ref-panel', '--ref-sunk', '--sys-surface-hover']],
  // What lies over the page (a menu, a dialog, a drawer) is a step lighter at night, with tiles of its own; a control that is off still says what it is.
  ['--ref-ink', ['--ref-up', '--ref-up-sunk']], ['--ref-soft', ['--ref-up', '--ref-up-sunk']], ['--ref-accent-text', ['--ref-up']],
  ['--ref-off', ['--ref-bg', '--ref-panel', '--ref-sunk', '--ref-up']],
  ['--ref-accent-ink', ['--ref-accent']], 
  ['--ref-accent-text', ['--ref-bg', '--ref-panel', '--ref-sunk', '--ref-accent-soft']],
  ['--ref-ok', ['--ref-panel', '--ref-bg', '--ref-okbg']], ['--ref-warn', ['--ref-panel', '--ref-bg', '--ref-warnbg']],
  ['--ref-bad', ['--ref-panel', '--ref-bg', '--ref-badbg']], ['--ref-info', ['--ref-panel', '--ref-bg', '--ref-infobg']],
]

const wordsLow = (look: string): string[] => {
  const low: string[] = []
  for (const side of [0, 1] as const) for (const [words, grounds] of TEXT) for (const ground of grounds) {
    const ratio = contrast(look, words, ground, side)
    if (ratio < 4.5) low.push(`${side ? 'dark' : 'light'} ${words} on ${ground}: ${ratio.toFixed(2)}`)
  }
  // The deep nav always wears the dark words, on a ground from the page's own side.
  for (const side of [0, 1] as const) for (const [words, least] of [['--ref-ink', 7], ['--ref-soft', 7], ['--ref-accent-text', 4.5]] as const) {
    const ratio = contrast(look, words, '--look-deep', 1, side)
    if (ratio < least) low.push(`deep nav ${words}: ${ratio.toFixed(2)}`)
  }
  // Words over a page's background: a wash of the look's colour in either mode, and that colour at night.
  for (const [ground, sides] of [['--look-wash', [0, 1]], ['--look-rich', [1]]] as const) for (const side of sides) for (const words of ['--ref-ink', '--ref-soft'] as const) {
    const ratio = contrast(look, words, ground, side)
    if (ratio < 4.5) low.push(`${side ? 'dark' : 'light'} ${words} on ${ground}: ${ratio.toFixed(2)}`)
  }
  // Placeholders and quiet marks are drawings, not reading: 3:1.
  for (const side of [0, 1] as const) { const ratio = contrast(look, '--ref-faint', '--ref-panel', side); if (ratio < 3) low.push(`${side ? 'dark' : 'light'} faint: ${ratio.toFixed(2)}`) }
  // The line round a field is how a field is found: 3:1 on the sheet and on what lies over it.
  for (const side of [0, 1] as const) for (const ground of ['--ref-panel', '--ref-up'] as const) { const ratio = contrast(look, '--ref-line2', ground, side); if (ratio < 3) low.push(`${side ? 'dark' : 'light'} field line on ${ground}: ${ratio.toFixed(2)}`) }
  // Night is charcoal with a trace of the house's colour, never a coloured ground: a yellow house is not olive.
  for (const ground of ['--ref-bg', '--ref-panel', '--ref-sunk', '--ref-up'] as const) { const rgb = colour(look, ground, 1), spread = Math.max(...rgb) - Math.min(...rgb); if (spread > .012) low.push(`dark ${ground} is coloured: ${spread.toFixed(3)}`) }
  return low
}
const chartLow = (look: string): string[] => {
  const low: string[] = [], names = ['--ref-accent-mark', '--sys-series-2', '--sys-series-3', '--sys-series-4']
  const lab = ([r, g, b]: number[]) => { const [l, m, s] = [.4122214708 * r! + .5363325363 * g! + .0514459929 * b!, .2119034982 * r! + .6806995451 * g! + .1073969566 * b!, .0883024619 * r! + .2817188376 * g! + .6299787005 * b!].map(Math.cbrt) as [number, number, number]; return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s] }
  // Deuteranopia (Machado, 2009), the common kind: one man in twenty.
  const missing = ([r, g, b]: number[]) => [.367322 * r! + .860646 * g! - .227968 * b!, .280085 * r! + .672501 * g! + .047413 * b!, -.01182 * r! + .04294 * g! + .968881 * b!].map((n) => Math.min(1, Math.max(0, n)))
  const apart = (a: number[], b: number[]) => Math.hypot(...lab(a).map((n, i) => n - lab(b)[i]!))
  for (const side of [0, 1] as const) {
    for (const name of names) { const ratio = contrast(look, name, '--ref-panel', side); if (ratio < 3) low.push(`${side ? 'dark' : 'light'} ${name}: ${ratio.toFixed(2)}`) }
    names.forEach((one, i) => names.slice(i + 1).forEach((other) => {
      const a = colour(look, one, side), b = colour(look, other, side), seen = apart(a, b), missed = apart(missing(a), missing(b))
      if (seen < .12) low.push(`${side ? 'dark' : 'light'} ${one} and ${other}: ${seen.toFixed(3)}`)
      if (missed < .07) low.push(`${side ? 'dark' : 'light'} ${one} and ${other} without green: ${missed.toFixed(3)}`)
    }))
  }
  return low
}
/** Every hue, from nearly black to nearly white, from grey to as strong as a screen shows; and some that are hard. */
const ANY = [...Array.from({ length: 24 }, (_, at) => at * 15).flatMap((h) => [.15, .3, .45, .6, .72, .84, .95].flatMap((l) => [.02, .06, .12, .2, .3].map((c) => hexFrom({ l, c, h })))), '#000000', '#ffffff', '#808080', '#ffd400', '#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#00ffff', '#ffff00', '#ff5a1f', '#1877f2', '#0a1f44', '#f5e6d3']

describe('the looks', () => {
  it('works out black on white as 21, so the sums can be trusted', () => {
    const [white, black] = [light([1, 1, 1]), light([0, 0, 0])]
    expect((white + 0.05) / (black + 0.05)).toBeCloseTo(21, 5)
    expect(light(colour('harbour', '--ref-panel', 0))).toBeCloseTo(1, 3)
  })
  it.each(LOOKS)('%s: words read on every ground, light and dark', (look) => { expect(wordsLow(look)).toEqual([]) })
  it.each(LOOKS)('%s: a chart\'s colours stand off the page and off each other, for eyes that miss green too', (look) => { expect(chartLow(look)).toEqual([]) })
})

/** 24 house colours evenly spread every 15 degrees around the colour wheel through ownLook. */
const WHEEL_24 = Array.from({ length: 24 }, (_, i) => hexFrom({ l: 0.52 + (i % 3) * 0.12, c: 0.14 + (i % 2) * 0.06, h: i * 15 }))

/** Full WCAG AA gate across look x frame x mode: 4.5 for words, 3.0 for large words, icons, field edges and focus ring. */
function gateLow(look: string, frame: Frame, side: 0 | 1): string[] {
  const mode = side ? 'dark' : 'light', vars = varsOf(look, true), out: string[] = []
  const at = (expr: string, s: 0 | 1 = side) => resolveExpr(vars, expr, s)
  const hold = (pair: string, fg: [number, number, number], bg: [number, number, number], min: number) => {
    const r = ratioOf(fg, bg)
    if (r < min) out.push(`${look} [${frame}] ${mode}: ${pair} = ${r.toFixed(2)} (< ${min})`)
  }
  // Page words (4.5:1)
  for (const [fg, grounds] of TEXT) for (const bg of grounds) hold(`${fg} on ${bg}`, at(`var(${fg})`), at(`var(${bg})`), 4.5)
  for (const fg of ['--ref-ink', '--ref-soft']) hold(`${fg} on --look-wash`, at(`var(${fg})`), at('var(--look-wash)'), 4.5)
  // Large words, icons, field edges (--ref-line2 / --sys-line-strong) and focus ring (--sys-focus): 3:1
  for (const bg of ['--ref-bg', '--ref-panel', '--ref-sunk']) {
    hold(`--ref-faint on ${bg}`, at('var(--ref-faint)'), at(`var(${bg})`), 3)
    hold(`--ref-line2 on ${bg}`, at('var(--ref-line2)'), at(`var(${bg})`), 3)
    hold(`--sys-focus on ${bg}`, at('var(--sys-focus)'), at(`var(${bg})`), 3)
  }
  // Frame-specific chrome pairs (night, pale, colour, side)
  if (frame === 'night') {
    const bg = at(frameDecls.night['--bos-frame']!, side)
    hold('--sys-ink on night frame', at('var(--ref-ink)', 1), bg, 4.5)
    hold('--sys-ink-muted on night frame', at('var(--ref-soft)', 1), bg, 4.5)
    hold('--sys-action-ink on night frame', at('var(--ref-accent-text)', 1), bg, 4.5)
    hold('--sys-focus on night frame', at('var(--sys-focus)', 1), bg, 3)
    hold('--ref-faint on night frame', at('var(--ref-faint)', 1), bg, 3)
  } else if (frame === 'pale') {
    const bg = at(frameDecls.pale['--bos-frame']!, side)
    hold('--sys-ink on pale frame', at('var(--ref-ink)', side), bg, 4.5)
    hold('--sys-ink-muted on pale frame', at('var(--ref-soft)', side), bg, 4.5)
    hold('--sys-action-ink on pale frame', at('var(--ref-accent-text)', side), bg, 4.5)
    hold('--sys-focus on pale frame', at('var(--sys-focus)', side), bg, 3)
    hold('--ref-faint on pale frame', at('var(--ref-faint)', side), bg, 3)
  } else if (frame === 'colour') {
    const cv = { ...vars, ...frameDecls.colour, ...frameDecls.colourOut }
    const bg = resolveExpr(cv, 'var(--bos-frame)', side)
    hold('--sys-ink on colour frame', resolveExpr(cv, 'var(--sys-ink)', side), bg, 4.5)
    hold('--sys-ink-muted on colour frame', resolveExpr(cv, 'var(--sys-ink-muted)', side), bg, 4.5)
    hold('--sys-focus on colour frame', resolveExpr(cv, 'var(--sys-focus)', side), bg, 3)
  } else {
    // side frame: both soft (--ref-panel / --ref-sunk) and deep (--look-deep)
    const deep = at('var(--look-deep)', side)
    hold('--sys-ink on side deep', at('var(--ref-ink)', 1), deep, 4.5)
    hold('--sys-ink-muted on side deep', at('var(--ref-soft)', 1), deep, 4.5)
    hold('--sys-action-ink on side deep', at('var(--ref-accent-text)', 1), deep, 4.5)
    hold('--sys-focus on side deep', at('var(--sys-focus)', 1), deep, 3)
  }
  return out
}

describe('WCAG AA contrast gate across every look, frame and mode', () => {
  it.each(LOOKS)('%s: holds WCAG AA across all frames and light/dark', (look) => {
    const low = FRAMES.flatMap((frame) => ([0, 1] as const).flatMap((side) => gateLow(look, frame, side)))
    expect(low).toEqual([])
  })
  it('holds WCAG AA for 24 house colours around the wheel across all frames and light/dark', () => {
    const low = WHEEL_24.flatMap((hex) => FRAMES.flatMap((frame) => ([0, 1] as const).flatMap((side) => gateLow(hex, frame, side))))
    expect(low).toEqual([])
  })
})

describe('a colour of one\'s own', () => {
  it('reads on every ground, whichever colour it is', () => { const low = [...new Set(ANY)].flatMap((hex) => wordsLow(hex).map((one) => `${hex} ${one}`)); expect(low.slice(0, 12), `${low.length} of ${ANY.length}`).toEqual([]) })
  it('gives a chart four colours that part, whichever it is', () => { const low = [...new Set(ANY)].flatMap((hex) => chartLow(hex).map((one) => `${hex} ${one}`)); expect(low.slice(0, 12), `${low.length} of ${ANY.length}`).toEqual([]) })
  it('stays itself wherever words can stand on it', () => {
    for (const hex of ['#ffd400', '#ff5a1f', '#1877f2', '#0a1f44', '#7b3fe4', '#0f766e']) { const was = lchOf(hex), look = ownLook(hex); expect(Math.abs(Number(look['--look-al']) - was.l), hex).toBeLessThan(.06) }
    expect(ownLook('#ffd400')['--look-on']).toBe('.18'); expect(ownLook('#1877f2')['--look-on']).toBe('.99')
  })
  it('is read however it is written, and nothing else gets into a page', () => {
    expect([hexOf('#E57'), hexOf('E4572E'), hexOf(' #e4572e '), hexOf('red'), hexOf('#12345'), hexOf(null)]).toEqual(['#ee5577', '#e4572e', '#e4572e', null, null, null])
    expect([lookFor('Plum'), lookFor('#E57'), lookFor('mauve')]).toEqual(['plum', '#ee5577', null])
    expect(worn('tide')).toEqual({ 'data-look': 'tide' }); expect(worn('"><script>')).toEqual({ 'data-look': 'harbour' })
    expect(wornTag('#e4572e')).toMatch(/^data-look="own" style="(--look-[a-z\d]+:(?:[\d.]+|light|dark);?)+"$/); expect(wornTag('" onload="x')).toBe('data-look="harbour"')
  })
})
/** The phone's bottom bar has no ground of its own: the names stand on the night sky of the workspace. */
describe('the bar at the thumb', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const bar = read('src/loved/thumb-bar.css'), sky = read('workspace/src/shell/horizon.css')
  const names = bar.match(/nav li > \* > :is\(span, b\) \{ color: ([^;]+);/)![1]!
  const night = (look: string) => (look === 'harbour' ? sky.match(/\[data-look='harbour'\] \[data-horizon\] \{[^}]*?--ws-night:\s*([^;]+);/) : sky.match(/\[data-horizon\] \{[^}]*?--ws-night:\s*([^;]+);/))![1]!
  const byte = (v: number) => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055))
  const LOGOS = { yellow: ['#ffd400', '#ffff00'], red: ['#ff0000', '#c2410c'], green: ['#00ff00', '#0f766e'], black: ['#000000'] }
  it.each([...LOOKS, ...Object.values(LOGOS).flat()])('says its names at 4.5:1 or more in %s, light and dark', (look) => {
    for (const side of [0, 1] as const) expect(ratioOf(resolveExpr(varsOf(look), names, side), resolveExpr(varsOf(look), night(look), side))).toBeGreaterThanOrEqual(4.5)
  })
  it('takes the colour of the logo, a grey for a black one, and stays as it was with none', () => {
    const paint = (look: string) => resolveExpr(varsOf(look), names, 0).map(byte)
    expect(paint('harbour')).toEqual([0xc1, 0xcc, 0xdf]); expect(resolveExpr({}, names, 0).map(byte)).toEqual([0xc1, 0xcc, 0xdf])
    const [r, g, b] = paint('#c2410c') as [number, number, number]; expect(r).toBeGreaterThan(g); expect(g).toBeGreaterThan(b)
    const green = paint('#0f766e') as [number, number, number]; expect(green[1]).toBeGreaterThan(green[0])
    const black = paint('#000000'); expect(Math.max(...black) - Math.min(...black)).toBeLessThan(4)
  })
  it('counts in the one colour every count of the frame has', () => {
    for (const mark of ['i', 'em']) expect(bar.match(new RegExp(`\\.bos-thumb\\[data-compact\\] nav li ${mark} \\{([^}]*)\\}`))![1]).toContain('background: var(--ws-count, #ffa580)')
  })
})
