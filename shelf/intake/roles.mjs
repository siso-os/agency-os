// Colours written into a library's own code, turned into the kit's roles, so the part follows the look and light or dark.
// shelve.mjs runs every file through roles(). Pictures that are meant to be a night scene, and brand marks, keep their own.
const SCENES = /hyperblur\/(map-route-replay|map-heat-dots|agent-file-diff)\.tsx$/
const mix = (role, share) => `color-mix(in oklab, var(--${role}) ${Math.round(share * 100)}%, transparent)`

/** Tailwind's own colour names, by what these parts mean with them. */
const STATE = { green: 'success', emerald: 'success', lime: 'success', red: 'destructive', rose: 'destructive', amber: 'warning', yellow: 'warning', orange: 'warning', blue: 'info', sky: 'info' }
const SERIES = { purple: 'chart-4', violet: 'chart-4', indigo: 'chart-1', cyan: 'chart-3', teal: 'chart-3', orange: 'chart-2', pink: 'chart-5' }
const INKS = { success: 'success-text', destructive: 'destructive-text', warning: 'warning-text', info: 'info-text' }
function tailwind(text) {
  return text
    // A state's colour needs no second version for the dark: the role has one.
    .replace(/(?<=[\s"'`])dark:(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke)-(?:green|emerald|lime|red|rose|amber|yellow|orange|blue|sky|purple|violet)-\d{2,3}(?:\/\d+)?(?=[\s"'`])/g, '')
    .replace(/\b(text|bg|border|ring|fill|stroke|from|to|via)-(green|emerald|lime|red|rose|amber|yellow|orange|blue|sky)-(\d{2,3})(\/\d+)?/g, (_, kind, name, step, thin = '') => { const role = STATE[name]; return `${kind}-${kind === 'text' ? INKS[role] : role}${thin || (kind === 'bg' && step <= 200 ? '/12' : '')}` })
    .replace(/var\(--color-(green|emerald|red|rose|amber|yellow|blue|sky)-\d{2,3}\)/g, (_, name) => `var(--${STATE[name]})`)
    .replace(/var\(--color-(purple|violet|indigo|cyan|teal|orange|pink)-\d{2,3}\)/g, (_, name) => `var(--${SERIES[name]})`)
    .replace(/\b(text|bg|border|ring|fill|stroke)-(purple|violet|indigo|cyan|teal|pink)-\d{2,3}/g, (_, kind, name) => `${kind}-${SERIES[name]}`)
}
/** Words thinner than this are too faint to read; the role for quiet words is not. */
export const legible = (text) => text.replace(/\btext-foreground\/(?:[2-5]\d|\[0?\.[2-5]\d*\])(?!\d)/g, 'text-muted-foreground').replace(/\btext-muted-foreground\/\d+/g, 'text-muted-foreground')
/** White cards and grey words, for the libraries that name them outright. */
function neutrals(text) {
  const grey = '(?:zinc|neutral|gray|slate|stone)'
  return text
    .replace(new RegExp(`(?<=[\\s"'\`])dark:(?:[\\w-]+:|group-[\\w\\[\\]=-]+:)*(?:text|bg|border|ring|fill|stroke|from|to|via|shadow|divide|placeholder)-(?:${grey}-\\d{2,3}|white|black)(?:\\/(?:\\d+|\\[[^\\]]*\\]))?(?=[\\s"'\`])`, 'g'), '')
    .replace(new RegExp(`\\bbg-(?:${grey}-(?:800|900|950)|black)(?![\\w/])`, 'g'), 'bg-foreground').replace(/\bbg-white(?![\w/])/g, 'bg-card').replace(new RegExp(`\\bbg-${grey}-(?:50|100)(\\/\\d+)?(?![\\w])`, 'g'), 'bg-muted$1').replace(new RegExp(`\\bbg-${grey}-(?:200|300)(\\/\\d+)?(?![\\w])`, 'g'), 'bg-border-strong$1').replace(new RegExp(`\\bbg-${grey}-(?:400|500|600)(\\/\\d+)?(?![\\w])`, 'g'), 'bg-muted-foreground$1')
    .replace(new RegExp(`\\btext-(?:${grey}-(?:700|800|900|950)|black)(\\/\\d+)?(?![\\w])`, 'g'), 'text-foreground$1').replace(new RegExp(`\\btext-${grey}-(?:300|400|500|600)(\\/\\d+)?(?![\\w])`, 'g'), 'text-muted-foreground$1').replace(new RegExp(`\\btext-(?:white|${grey}-(?:50|100|200))(?![\\w/])`, 'g'), 'text-background')
    .replace(new RegExp(`\\b(border|ring|divide)-(?:${grey}-(?:100|200|300)|black\\/\\d+)(?:\\/\\d+)?(?![\\w])`, 'g'), '$1-border').replace(new RegExp(`\\b(border|ring|divide)-${grey}-\\d{3}(\\/\\d+)?(?![\\w])`, 'g'), '$1-border-strong')
    .replace(new RegExp(`\\b(fill|stroke)-${grey}-(?:[5-9]\\d{2})(?![\\w])`, 'g'), '$1-foreground').replace(new RegExp(`\\b(fill|stroke)-${grey}-(?:50|[1-4]\\d{2}|100)(?![\\w])`, 'g'), '$1-border-strong')
}

/** Hyperblur draws on black. Its hexes, by the job each one does. */
const NIGHT = {
  foreground: 'ededed ececee e4e4e7 d4d4d4 f5f5f5 fafafa', 'primary-foreground': 'fff ffffff', 'muted-foreground': '8f8f8f a1a1a1 a1a1aa 6f6f6f 6b6b6b 7a7a7a 71717a 5a5a5a',
  'border-strong': '4a4a4a 3a3a3a 333 333333 3f3f46', border: '262626 2a2a2a 272727 222 222222 2c2c2c 1d1d1d', muted: '1c1c1c 1a1a1a 171717 131313', card: '141414 121212 111 111111 111113 0d0d0d 0b0b0b 0a0a0a 0b0d12',
  'chart-1': '2f7bff 4d86ff 6a8ffa 5b9dff', 'chart-2': 'fbbf24 f5b544 f5b301 f5a524', 'chart-3': '22c3a6 14b8a6', 'chart-4': '8b5cf6 a78bfa c084fc 8b8cf6', 'chart-5': 'f472b6 ec4899 6b7a99',
  success: '34d399 3ecf8e 4ade80 22c55e 3ddc84 86efac', destructive: 'fb7185 ff6b6b ff7a6b ef4444 ff4d4d ff6b5b',
}
const night = Object.fromEntries(Object.entries(NIGHT).flatMap(([role, all]) => all.split(' ').map((hex) => [hex, `var(--${role})`])))
night['7fb3ff'] = night['8dbcff'] = 'color-mix(in oklab, var(--chart-1) 62%, var(--card))'; night['1a4a94'] = 'color-mix(in oklab, var(--chart-1) 55%, var(--card))'; night['112a52'] = 'color-mix(in oklab, var(--chart-1) 28%, var(--card))'
const GLOW = [[/^127, ?179, ?255$/, 'chart-1'], [/^245, ?181, ?68$/, 'warning'], [/^255, ?122, ?107$/, 'destructive'], [/^74, ?222, ?128$/, 'success'], [/^237, ?237, ?237$/, 'foreground'], [/^255, ?255, ?255$/, 'foreground'], [/^[12]?\d, ?[12]?\d, ?[12]?\d$/, 'card']]
/** A hex the lists above do not name: a grey by how light it is (`onWhite` for a part drawn on white), a colour by its hue. */
function nearest(hex, onWhite) {
  const [r, g, b] = (hex.length === 3 ? [...hex].map((one) => one + one) : hex.match(/../g)).map((one) => parseInt(one, 16)), top = Math.max(r, g, b), low = Math.min(r, g, b), light = (top + low) / 2
  if (top - low < 26 || (light > 225 && top - low < 40)) {
    const ink = onWhite ? 255 - light : light
    return `var(--${ink >= 185 ? 'foreground' : ink >= 90 ? 'muted-foreground' : ink >= 48 ? 'border-strong' : ink >= 32 ? 'border' : ink >= 20 ? 'muted' : 'card'})`
  }
  const hue = (60 * (top === r ? ((g - b) / (top - low) + 6) % 6 : top === g ? (b - r) / (top - low) + 2 : (r - g) / (top - low) + 4)) % 360, role = hue < 16 || hue >= 345 ? 'destructive' : hue < 70 ? 'chart-2' : hue < 158 ? 'success' : hue < 198 ? 'chart-3' : hue < 242 ? 'chart-1' : hue < 300 ? 'chart-4' : 'chart-5'
  return (onWhite ? light > 215 : light < 45) ? `color-mix(in oklab, var(--${role}) 14%, var(--card))` : (onWhite ? light < 60 : light > 200) ? 'var(--foreground)' : `var(--${role})`
}
const ON_WHITE = /hyperblur\/(local-hours-map|shop-reviews)\.tsx$/
function daylight(text, onWhite) {
  return text.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (all, hex) => (onWhite ? null : night[hex.toLowerCase()]) ?? nearest(hex, onWhite))
    .replace(/rgba\((\d+, ?\d+, ?\d+), ?(\.?\d*\.?\d+)\)/g, (all, rgb, share) => { const black = /^0, ?0, ?0$/.test(rgb), role = !black && GLOW.find(([at]) => at.test(rgb))?.[1]; return role ? mix(role, Number(share)) : black ? mix('foreground', Number(share) * .22) : all })
    .replace(/mix-blend-mode: screen;\s*/g, '').replace(/color-scheme: dark;?|colorScheme: ["']dark["'],?/g, '')
    // Its own mixing of two hexes becomes the browser's.
    .replace(/function mix\(a: string, b: string, t: number\) \{[\s\S]*?\n\}/, 'function mix(a: string, b: string, t: number) {\n  return `color-mix(in oklab, ${b} ${Math.round(t * 100)}%, ${a})`;\n}').replace(/function hexRgb\(hex: string\)[\s\S]*?\n\}\n/, '')
}

/** Charts that say "better" and "worse": green and red, not whatever the second and fifth colours happen to be. */
const VERDICT = /\/chart-(candlestick|bar-negative|histogram|line-difference|line-dots|waffle|waterfall|mosaic|radial-gauge)\.tsx$/
/** Evil Charts writes light and dark hexes side by side; each pair is one of ours. */
const EVIL = { d97706: 'chart-2', b45309: 'chart-2', f59e0b: 'warning', ea580c: 'chart-2', f97316: 'chart-2', '2563eb': 'chart-1', '4f46e5': 'chart-1', '2f6bff': 'chart-1', '0284c7': 'chart-3', '0891b2': 'chart-3', '0d9488': 'chart-3', '7c3aed': 'chart-4', '6d28d9': 'chart-4', a6cc00: 'chart-3', c3f000: 'chart-3', e11d48: 'destructive', dc2626: 'destructive', ec4899: 'chart-4', '059669': 'success', '84cc16': 'chart-3', '475569': 'chart-5', '0f172a': 'foreground', '18181b': 'foreground', '0a0a0a': 'foreground', '171717': 'foreground', a1a1aa: 'border-strong', d4d4d4: 'border-strong', '62c9d4': 'chart-1', '007292': 'chart-3', d41f12: 'destructive', f37a00: 'chart-2' }
const SHADE = { a855f7: ['chart-4', 72], '6366f1': ['chart-1', 72], '0ea5e9': ['chart-3', 72], '10b981': ['success', 72], '262626': ['foreground', 88], '3d3d3d': ['foreground', 76], '545454': ['foreground', 64], '6b6b6b': ['foreground', 52], '7d7d7d': ['foreground', 40], '8b5cf6': ['chart-4', 100], f87171: ['destructive', 100], fbbf24: ['chart-2', 100], '60a5fa': ['chart-1', 100], '93c5fd': ['chart-3', 100] }
const evil = (hex) => { const at = hex.toLowerCase(); return EVIL[at] ? `var(--${EVIL[at]})` : SHADE[at] ? (SHADE[at][1] === 100 ? `var(--${SHADE[at][0]})` : `color-mix(in oklab, var(--${SHADE[at][0]}) ${SHADE[at][1]}%, var(--background))`) : null }
function evilcharts(text) {
  return text.replace(/light: \[((?:"#[0-9a-fA-F]{3,6}"(?:, )?)+)\],(\s*)dark: \[[^\]]*\]/g, (all, list, gap) => { const own = list.match(/#[0-9a-fA-F]+/g).map((one) => evil(one.slice(1))); return own.every(Boolean) ? `light: [${own.map((one) => JSON.stringify(one)).join(', ')}],${gap}dark: [${own.map((one) => JSON.stringify(one)).join(', ')}]` : all })
    .replace(/\b(bg|border)-\[#([0-9a-fA-F]{6})\] dark:\1-(?:\[#[0-9a-fA-F]{6}\]|white)/g, (all, kind, hex) => { const one = evil(hex); return one ? `${kind}-[${one.replaceAll(', ', ',').replaceAll(' ', '_')}]` : all })
    .replace(/color: "#([0-9a-fA-F]{6})"/g, (all, hex) => { const one = evil(hex); return one ? `color: ${JSON.stringify(one)}` : all })
    // It writes "primary" where it means the darkest words; ours is the colour of a button.
    .replace(/\btext-primary(?![\w-])/g, 'text-foreground')
}
/** One colour alone is the first one. shadcn's own theme led with the second. */
const SLOT = /(?<=--(?:color-|ts-)?|\b(?:bg|text|fill|stroke|border)-)chart-([1-5])(?!\d)/g
function first(text) {
  const used = [...new Set([...text.matchAll(SLOT)].map((hit) => hit[1]))].sort()
  return !used.length || used.includes('1') ? text : text.replace(SLOT, (all, n) => (n === used[0] ? 'chart-1' : all))
}
export function roles(lib, rel, text) {
  if (!/\.(tsx?|css)$/.test(rel)) return text
  if (lib === 'hyperblur') return SCENES.test(rel) ? text : daylight(text, ON_WHITE.test(rel))
  if (lib === 'evilcharts') return tailwind(evilcharts(text))
  if (lib === 'kokonutui' || lib === 'bollard') return tailwind(neutrals(text))
  if (lib === 'esuiss' && /radar-chart/.test(rel)) return first(tailwind(text.replace(/var\(--color-green-500\)/g, 'var(--chart-1)')))
  if (lib === 'goodui') return tailwind(text.replace(/--pc-fg:#fff/g, '--pc-fg:var(--card)').replace(/\.dark \.pc-[\w-]+(?:\[data-tone=\w+\])?\{[^}]*oklch[^}]*\}/g, '').replace(/oklch\((0?\.\d+) (0?\.\d+) (\d+)\)/g, (all, light, strong, hue) => (Number(strong) < .06 ? 'var(--card)' : `var(--${hue < 40 ? 'destructive' : hue < 110 ? 'warning' : hue < 180 ? 'success' : 'info'})`)))
  if (lib === 'panelo') return text.replace(/'oklch\(from var\(--(?:ai-from|tone-green-solid)\)[^']*'/g, "'var(--chart-1)'")
  if (lib === 'esuiss' || lib === 'drift-ui') return tailwind(text)
  if (lib === 'cnippet') return first(tailwind(text.replace(/#2563eb/g, 'var(--chart-1)').replace(/#60a5fa/g, 'color-mix(in oklab, var(--chart-1) 45%, var(--card))')))
  if (lib === 'organui') return text.replace(SLOT, (all, n) => (n < 3 ? `chart-${3 - n}` : all))
  if (lib === 'vip-ui' && VERDICT.test(`/${rel}`)) return text.replace(/--ts-chart-2\b/g, '--success').replace(/--ts-chart-5\b/g, '--destructive').replace(/--ts-chart-3\b/g, '--warning')
  if (lib === 'vip-ui' && /chart-(heatmap-calendar|contour)\.tsx$/.test(rel)) return text.replace(/--ts-chart-([12])\b/g, (_, n) => `--ts-chart-${3 - n}`)
  return lib === 'shadcn-ui' || lib === 'vip-ui' ? first(text) : text
}
