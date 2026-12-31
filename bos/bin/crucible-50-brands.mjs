#!/usr/bin/env node
// Deterministic 50-brand skinning, WCAG 2.1 + APCA Lc contrast, and --sys-* <-> --ui-* token bridge crucible.
// Resolves 50 synthetic white-label SME brands in both light and dark modes (100 themes) using BOS's real look math
// (own-look.ts + looks.css + ui/tokens/default.css + token-bridge.css) and fails closed on any contrast, cycle,
// undefined token, or off-scale geometry regression.
//
// Usage:
//   node bos/bin/crucible-50-brands.mjs                       human-readable summary
//   node bos/bin/crucible-50-brands.mjs --json                deterministic bos.brand-crucible/1 JSON receipt
//   node bos/bin/crucible-50-brands.mjs --self-test-planted-break [--json]
//                                                             injects a low-contrast brand and proves exit 1
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ownLook } from '../src/frame/own-look.ts'
import { onScale } from './one-scale.mjs'

const DEFAULT_CSS_URL = new URL('../../ui/tokens/default.css', import.meta.url)
const LOOKS_CSS_URL = new URL('../src/frame/looks.css', import.meta.url)
const BRIDGE_CSS_URL = new URL('../src/frame/token-bridge.css', import.meta.url)

/** 50 diverse white-label SME brand seeds spanning 8+ industries and full hue/lightness/chroma extremes. */
export const BRAND_SEEDS_50 = Object.freeze([
  { id: 'amber-kiln', name: 'Amber Kiln Pottery', industry: 'craft', archetype: 'high-saturation terracotta', seedHex: '#c8522b', sheet: 'tint' },
  { id: 'north-ledger', name: 'North Ledger Accounting', industry: 'agency', archetype: 'cool slate', seedHex: '#3b4f68', sheet: 'white' },
  { id: 'linen-table', name: 'Linen Table Bistro', industry: 'hospitality', archetype: 'light warm paper', seedHex: '#c49a6c', sheet: 'tint' },
  { id: 'volt-courier', name: 'Volt Courier Express', industry: 'logistics', archetype: 'neon lime', seedHex: '#84cc16', sheet: 'white' },
  { id: 'indigo-loom', name: 'Indigo Loom Textiles', industry: 'retail', archetype: 'deep indigo', seedHex: '#2e2a72', sheet: 'white' },
  { id: 'gilded-press', name: 'Gilded Press Publishing', industry: 'studio', archetype: 'luxury gold', seedHex: '#b88928', sheet: 'tint' },
  { id: 'obsidian-type', name: 'Obsidian Type Foundry', industry: 'studio', archetype: 'monochrome ink', seedHex: '#1f2328', sheet: 'white' },
  { id: 'mint-dental', name: 'Mint Leaf Dental', industry: 'clinic', archetype: 'pastel mint', seedHex: '#6ee7b7', sheet: 'white' },
  { id: 'signal-mart', name: 'Signal Mart Grocer', industry: 'retail', archetype: 'high-contrast retail red', seedHex: '#d92626', sheet: 'white' },
  { id: 'cobalt-freight', name: 'Cobalt Freight Line', industry: 'logistics', archetype: 'cobalt marine', seedHex: '#1d4ed8', sheet: 'white' },
  { id: 'cedar-roast', name: 'Cedar Roast Coffee', industry: 'hospitality', archetype: 'roasted espresso', seedHex: '#6b3e26', sheet: 'tint' },
  { id: 'fern-botanical', name: 'Fern Botanical Florist', industry: 'retail', archetype: 'forest pine', seedHex: '#166534', sheet: 'tint' },
  { id: 'saffron-spice', name: 'Saffron Pantry Kitchen', industry: 'hospitality', archetype: 'bright saffron', seedHex: '#eab308', sheet: 'tint' },
  { id: 'orchid-spa', name: 'Orchid Wellness Spa', industry: 'clinic', archetype: 'soft lavender', seedHex: '#a78bfa', sheet: 'white' },
  { id: 'crimson-wrench', name: 'Crimson Wrench Auto', industry: 'craft', archetype: 'garage crimson', seedHex: '#991b1b', sheet: 'white' },
  { id: 'teal-harbor', name: 'Teal Harbor Marine', industry: 'logistics', archetype: 'lagoon teal', seedHex: '#0d9488', sheet: 'white' },
  { id: 'copper-anvil', name: 'Copper Anvil Metalwork', industry: 'craft', archetype: 'burnished copper', seedHex: '#b45309', sheet: 'tint' },
  { id: 'plum-atelier', name: 'Plum Atelier Tailors', industry: 'studio', archetype: 'royal plum', seedHex: '#7e22ce', sheet: 'tint' },
  { id: 'cyan-optics', name: 'Cyan Optics Lab', industry: 'clinic', archetype: 'electric cyan', seedHex: '#06b6d4', sheet: 'white' },
  { id: 'coral-bakery', name: 'Coral Hearth Bakery', industry: 'hospitality', archetype: 'warm coral', seedHex: '#f97316', sheet: 'tint' },
  { id: 'pine-vet', name: 'Pine Ridge Veterinary', industry: 'clinic', archetype: 'sage pine', seedHex: '#2f6f4e', sheet: 'white' },
  { id: 'magenta-print', name: 'Magenta Print House', industry: 'agency', archetype: 'vivid magenta', seedHex: '#db2777', sheet: 'white' },
  { id: 'granite-law', name: 'Granite & Cole Legal', industry: 'agency', archetype: 'charcoal steel', seedHex: '#374151', sheet: 'white' },
  { id: 'butter-creamery', name: 'Buttercup Creamery', industry: 'retail', archetype: 'pastel lemon', seedHex: '#fde047', sheet: 'tint' },
  { id: 'azure-travel', name: 'Azure Compass Travel', industry: 'hospitality', archetype: 'sky azure', seedHex: '#0284c7', sheet: 'white' },
  { id: 'burgundy-cellar', name: 'Burgundy Cellar Wines', industry: 'hospitality', archetype: 'deep claret', seedHex: '#7f1d1d', sheet: 'tint' },
  { id: 'jade-clinic', name: 'Jade Path Clinic', industry: 'clinic', archetype: 'jade green', seedHex: '#059669', sheet: 'white' },
  { id: 'ochre-arch', name: 'Ochre Studio Architects', industry: 'studio', archetype: 'desert ochre', seedHex: '#a16207', sheet: 'tint' },
  { id: 'cerulean-pool', name: 'Cerulean Pool Care', industry: 'craft', archetype: 'pool cerulean', seedHex: '#0ea5e9', sheet: 'white' },
  { id: 'rosewood-music', name: 'Rosewood Luthier Shop', industry: 'craft', archetype: 'rosewood', seedHex: '#9f1239', sheet: 'tint' },
  { id: 'silver-watch', name: 'Silver Dial Horology', industry: 'retail', archetype: 'cool silver', seedHex: '#94a3b8', sheet: 'white' },
  { id: 'lime-cycle', name: 'Lime Pedal Bike Shop', industry: 'retail', archetype: 'bright chartreuse', seedHex: '#a3e635', sheet: 'white' },
  { id: 'navy-chambers', name: 'Navy Wharf Chambers', industry: 'agency', archetype: 'midnight navy', seedHex: '#1e3a5f', sheet: 'white' },
  { id: 'apricot-gelato', name: 'Apricot Lane Gelato', industry: 'hospitality', archetype: 'pastel peach', seedHex: '#fdba74', sheet: 'tint' },
  { id: 'emerald-solar', name: 'Emerald Grid Solar', industry: 'logistics', archetype: 'bright emerald', seedHex: '#10b981', sheet: 'white' },
  { id: 'violet-audio', name: 'Violet Wave Mastering', industry: 'studio', archetype: 'deep violet', seedHex: '#5b21b6', sheet: 'white' },
  { id: 'rust-timber', name: 'Rust & Timber Joinery', industry: 'craft', archetype: 'burnt sienna', seedHex: '#9a3412', sheet: 'tint' },
  { id: 'glacier-physio', name: 'Glacier Peak Physio', industry: 'clinic', archetype: 'ice blue', seedHex: '#7dd3fc', sheet: 'white' },
  { id: 'marigold-books', name: 'Marigold Corner Books', industry: 'retail', archetype: 'marigold', seedHex: '#f59e0b', sheet: 'tint' },
  { id: 'berry-patisserie', name: 'Berry Crown Patisserie', industry: 'hospitality', archetype: 'raspberry', seedHex: '#be185d', sheet: 'tint' },
  { id: 'moss-landscape', name: 'Moss Stone Landscaping', industry: 'craft', archetype: 'olive moss', seedHex: '#4d7c0f', sheet: 'tint' },
  { id: 'graphite-cargo', name: 'Graphite Cargo Systems', industry: 'logistics', archetype: 'deep graphite', seedHex: '#111827', sheet: 'white' },
  { id: 'flamingo-events', name: 'Flamingo Street Events', industry: 'agency', archetype: 'flamingo pink', seedHex: '#f43f5e', sheet: 'white' },
  { id: 'periwinkle-care', name: 'Periwinkle Home Care', industry: 'clinic', archetype: 'periwinkle', seedHex: '#6366f1', sheet: 'white' },
  { id: 'sandstone-inn', name: 'Sandstone Courtyard Inn', industry: 'hospitality', archetype: 'warm sand', seedHex: '#d6c3a5', sheet: 'tint' },
  { id: 'turquoise-surf', name: 'Turquoise Reef Boards', industry: 'retail', archetype: 'bright turquoise', seedHex: '#14b8a6', sheet: 'white' },
  { id: 'aubergine-frame', name: 'Aubergine Gallery Framing', industry: 'studio', archetype: 'dark aubergine', seedHex: '#4c1d95', sheet: 'tint' },
  { id: 'vermilion-sign', name: 'Vermilion Signcraft', industry: 'craft', archetype: 'signal vermilion', seedHex: '#ea580c', sheet: 'white' },
  { id: 'chalk-ceramics', name: 'Chalk & Clay Studio', industry: 'studio', archetype: 'near-white chalk', seedHex: '#f1f5f9', sheet: 'tint' },
  { id: 'midnight-dispatch', name: 'Midnight Patrol Dispatch', industry: 'logistics', archetype: 'near-black ink', seedHex: '#090d16', sheet: 'white' },
])

export const PLANTED_BREAK_BRAND = Object.freeze({
  id: 'planted-low-contrast',
  name: 'Planted Low-Contrast Fault',
  mode: 'light',
  tokens: {
    canvas: '#ffffff',
    surface: '#ffffff',
    ink: '#cccccc',
    muted: '#dddddd',
    accent: '#f0f0f0',
    onAccent: '#ffffff',
    accentText: '#cccccc',
    danger: '#f2b8b5',
    dangerTint: '#fce8e6',
    warning: '#f5dc99',
    warningTint: '#fef7e0',
    success: '#b7e4c7',
    successTint: '#e9f7ef',
    info: '#b3d4fc',
    infoTint: '#e8f0fe',
    border: '#eeeeee',
    focus: '#e6e6e6',
  },
})

export const THRESHOLDS = Object.freeze({
  bodyWcag: 4.5,
  bodyApcaLc: 60,
  mutedWcag: 4.5,
  accentWcag: 4.5,
  statusWcag: 4.5,
  borderWcag: 3.0,
  focusWcag: 3.0,
})

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const declared = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))

function splitArgs(inside) {
  const out = ['']
  let depth = 0
  for (const ch of inside) {
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (ch === ',' && depth === 0) out.push('')
    else out[out.length - 1] += ch
  }
  return out.map((part) => part.trim())
}

function replaceCalls(text, name, transform) {
  const needle = `${name}(`
  let cursor = text.lastIndexOf(needle)
  while (cursor >= 0) {
    const prevChar = cursor > 0 ? text[cursor - 1] : ''
    if (/[\w-]/.test(prevChar)) {
      cursor = text.lastIndexOf(needle, cursor - 1)
      continue
    }
    let end = cursor + needle.length
    let depth = 1
    while (depth > 0 && end < text.length) {
      if (text[end] === '(') depth++
      else if (text[end] === ')') depth--
      end++
    }
    const inner = text.slice(cursor + needle.length, end - 1)
    const original = text.slice(cursor, end)
    const replaced = transform(inner)
    if (replaced === original) {
      cursor = cursor > 0 ? text.lastIndexOf(needle, cursor - 1) : -1
    } else {
      text = text.slice(0, cursor) + replaced + text.slice(end)
      cursor = text.lastIndexOf(needle)
    }
  }
  return text
}

function evalMath(expr) {
  if (!/^[\d\s.+*/()-]+$/.test(expr)) throw new Error(`Unsupported calc expression: ${expr}`)
  return String(Function(`"use strict"; return (${expr});`)())
}

const clamp01 = (n) => Math.min(1, Math.max(0, n))
const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * clamp01(v) ** (1 / 2.4) - 0.055)

export function hexToSrgb(hex) {
  const clean = hex.trim().toLowerCase()
  const full = clean.length === 4 ? `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}` : clean
  if (!/^#[0-9a-f]{6}$/.test(full)) throw new Error(`Invalid hex colour: ${hex}`)
  return [
    parseInt(full.slice(1, 3), 16) / 255,
    parseInt(full.slice(3, 5), 16) / 255,
    parseInt(full.slice(5, 7), 16) / 255,
  ]
}

export function srgbToHex([r, g, b]) {
  return `#${[r, g, b].map((c) => Math.round(clamp01(c) * 255).toString(16).padStart(2, '0')).join('')}`
}

function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklchToLinear(l, c, h) {
  const rad = (h * Math.PI) / 180
  const a = c * Math.cos(rad)
  const b = c * Math.sin(rad)
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    clamp01(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    clamp01(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    clamp01(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ]
}

function parseColorToLinear(expr) {
  const clean = expr.trim()
  if (clean.startsWith('#')) return hexToSrgb(clean).map(srgbToLinear)
  const match = clean.match(/^oklch\(([^/)]+)\)$/)
  if (!match) throw new Error(`Cannot parse colour expression: ${clean}`)
  const [l, c, h] = match[1].trim().split(/\s+/).map(Number)
  if (![l, c, h].every(Number.isFinite)) throw new Error(`Invalid oklch values: ${clean}`)
  return oklchToLinear(l, c, h)
}

/** WCAG 2.1 contrast ratio from two sRGB [0..1] triples (or #hex strings). */
export function wcagContrast(fg, bg) {
  const a = typeof fg === 'string' ? hexToSrgb(fg) : fg
  const b = typeof bg === 'string' ? hexToSrgb(bg) : bg
  const lum = ([r, g, bl]) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(bl)
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** APCA-W3 (0.0.98G-4g) perceptual lightness contrast Lc from text sRGB and background sRGB (or #hex). */
export function apcaContrast(textColor, bgColor) {
  const txt = typeof textColor === 'string' ? hexToSrgb(textColor) : textColor
  const bg = typeof bgColor === 'string' ? hexToSrgb(bgColor) : bgColor
  const yFrom = ([r, g, b]) => 0.2126729 * (clamp01(r) ** 2.4) + 0.7151522 * (clamp01(g) ** 2.4) + 0.0721750 * (clamp01(b) ** 2.4)
  const softClamp = (y) => (y > 0.022 ? y : y + (0.022 - y) ** 1.414)
  const yTxt = softClamp(yFrom(txt))
  const yBg = softClamp(yFrom(bg))
  if (Math.abs(yBg - yTxt) < 0.0005) return 0
  if (yBg > yTxt) {
    const sapc = (yBg ** 0.56 - yTxt ** 0.57) * 1.14
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100
  }
  const sapc = (yBg ** 0.65 - yTxt ** 0.62) * 1.14
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100
}

function loadSheets() {
  const defaultCss = stripComments(readFileSync(DEFAULT_CSS_URL, 'utf8'))
  const looksCss = stripComments(readFileSync(LOOKS_CSS_URL, 'utf8'))
  const bridgeCssRaw = readFileSync(BRIDGE_CSS_URL, 'utf8')
  const bridgeCss = stripComments(bridgeCssRaw)

  const defaultRoot = declared(defaultCss.match(/:root\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const defaultSys = declared(defaultCss.match(/:root,\s*\[data-look\]\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const lookDefaults = declared(looksCss.match(/\[data-look\]\s*\{\s*(--look-ald:[^}]*)\}/)?.[1] ?? '')
  const lookRoles = declared(looksCss.match(/\n\s*\[data-look\]\s*\{\n([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const lookTint = declared(looksCss.match(/\[data-sheet='tint'\]\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const bridgeRoot = declared(bridgeCss.match(/:root\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const bridgeMap = declared(bridgeCss.match(/:root,\s*\[data-look\]\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')
  const bridgeHost = declared(bridgeCss.match(/\[data-ui-host\]\s*\{([\s\S]*?)\n\s*\}/)?.[1] ?? '')

  return {
    defaultCss,
    looksCss,
    bridgeCssRaw,
    bridgeCss,
    defaultRoot,
    defaultSys,
    lookDefaults,
    lookRoles,
    lookTint,
    bridgeRoot,
    bridgeMap,
    bridgeHost,
  }
}

function extractVarCalls(value) {
  const refs = []
  let idx = value.indexOf('var(')
  while (idx >= 0) {
    let end = idx + 4
    let depth = 1
    while (depth > 0 && end < value.length) {
      if (value[end] === '(') depth++
      else if (value[end] === ')') depth--
      end++
    }
    const inside = value.slice(idx + 4, end - 1)
    const [name = '', ...rest] = splitArgs(inside)
    if (name.startsWith('--')) {
      refs.push({ name, fallback: rest.length ? rest.join(', ').trim() : null })
    }
    idx = value.indexOf('var(', end)
  }
  return refs
}

/** Static audit of token-bridge.css: undefined --sys-* refs, var() cycles, and off-scale/raw literals. */
export function auditTokenBridge(sheets = loadSheets()) {
  const definedAll = new Set([
    ...Object.keys(sheets.defaultRoot),
    ...Object.keys(sheets.defaultSys),
    ...Object.keys(sheets.lookDefaults),
    ...Object.keys(sheets.lookRoles),
    ...Object.keys(sheets.lookTint),
    ...Object.keys(sheets.bridgeRoot),
    ...Object.keys(sheets.bridgeMap),
  ])

  const allDecls = {
    ...sheets.defaultRoot,
    ...sheets.defaultSys,
    ...sheets.lookDefaults,
    ...sheets.lookRoles,
    ...sheets.bridgeRoot,
    ...sheets.bridgeMap,
  }

  const unresolvedVars = []
  const bridgeDecls = { ...sheets.bridgeRoot, ...sheets.bridgeMap, ...sheets.bridgeHost }
  for (const [prop, val] of Object.entries(bridgeDecls)) {
    for (const ref of extractVarCalls(val)) {
      const hasPrimary = definedAll.has(ref.name)
      if (!hasPrimary) {
        if (ref.fallback) {
          const fallbackRefs = extractVarCalls(ref.fallback)
          const fallbackValid = fallbackRefs.length > 0 && fallbackRefs.every((f) => definedAll.has(f.name))
          if (!fallbackValid) unresolvedVars.push(`${prop} -> ${ref.name} (unresolved fallback: ${ref.fallback})`)
        } else {
          unresolvedVars.push(`${prop} -> ${ref.name}`)
        }
      }
    }
  }

  // Build full directed dependency graph over all custom properties (including reverse [data-ui-host] edges)
  // to prove zero cycles across the entire token graph.
  const graph = new Map()
  const addEdges = (table) => {
    for (const [prop, val] of Object.entries(table)) {
      if (!graph.has(prop)) graph.set(prop, new Set())
      for (const ref of extractVarCalls(val)) {
        graph.get(prop).add(ref.name)
        if (ref.fallback) {
          for (const fb of extractVarCalls(ref.fallback)) graph.get(prop).add(fb.name)
        }
      }
    }
  }
  addEdges(allDecls)
  addEdges(sheets.bridgeHost)

  const state = new Map() // 0/undefined = unvisited, 1 = visiting, 2 = visited
  const cycles = []
  const stack = []
  const dfs = (node) => {
    state.set(node, 1)
    stack.push(node)
    for (const next of graph.get(node) ?? []) {
      const st = state.get(next)
      if (st === 1) {
        const start = stack.indexOf(next)
        cycles.push([...stack.slice(start), next].join(' -> '))
      } else if (!st && graph.has(next)) {
        dfs(next)
      }
    }
    stack.pop()
    state.set(node, 2)
  }
  for (const node of graph.keys()) {
    if (!state.get(node)) dfs(node)
  }

  const scaleResult = onScale(sheets.bridgeCssRaw)
  const rawPxMatches = sheets.bridgeCss.match(/\b\d+(?:\.\d+)?px\b/g) ?? []
  const rawColorMatches = [
    ...(sheets.bridgeCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []),
    ...(sheets.bridgeCss.match(/\b(?:rgba?|hsla?|oklch|oklab)\s*\(/gi) ?? []),
  ]

  const uiTokens = Object.keys(sheets.bridgeMap).filter((k) => k.startsWith('--ui-'))

  return {
    totalUiTokens: uiTokens.length,
    unresolvedVars,
    cycles,
    offScaleCount: scaleResult.off.length,
    rawPxCount: rawPxMatches.length,
    rawColorCount: rawColorMatches.length,
    ok:
      uiTokens.length >= 60 &&
      unresolvedVars.length === 0 &&
      cycles.length === 0 &&
      scaleResult.off.length === 0 &&
      rawPxMatches.length === 0 &&
      rawColorMatches.length === 0,
  }
}

function resolveCssColor(vars, expr, side) {
  let text = expr
  for (let pass = 0; pass < 12; pass++) {
    const prev = text
    text = replaceCalls(text, 'var', (inside) => {
      const [name = '', fallback = ''] = splitArgs(inside)
      const found = vars[name]
      return found !== undefined && found !== 'initial' ? found : fallback
    })
    text = replaceCalls(text, 'light-dark', (inside) => splitArgs(inside)[side] ?? '')
    text = replaceCalls(text, 'min', (inside) => (/[a-z]/i.test(inside) ? `min(${inside})` : String(Math.min(...splitArgs(inside).map((v) => Number(evalMath(v)))))))
    text = replaceCalls(text, 'max', (inside) => (/[a-z]/i.test(inside) ? `max(${inside})` : String(Math.max(...splitArgs(inside).map((v) => Number(evalMath(v)))))))
    text = replaceCalls(text, 'calc', (inside) => (/[a-z]/i.test(inside) ? `calc(${inside})` : evalMath(inside)))
    if (text === prev) break
  }
  text = replaceCalls(text, 'color-mix', (inside) => {
    const [, c1 = '', c2 = ''] = splitArgs(inside)
    const splitPct = (part) => {
      const m = part.match(/^(.+?)\s+([\d.]+)%$/)
      return m ? [m[1].trim(), Number(m[2]) / 100] : [part.trim(), null]
    }
    let [aExpr, aPct] = splitPct(c1)
    let [bExpr, bPct] = splitPct(c2)
    if (aPct == null && bPct == null) { aPct = 0.5; bPct = 0.5 }
    else if (aPct == null) aPct = 1 - bPct
    else if (bPct == null) bPct = 1 - aPct
    const aLab = linearToOklab(parseColorToLinear(aExpr))
    const bLab = linearToOklab(parseColorToLinear(bExpr))
    const mix = [0, 1, 2].map((i) => aLab[i] * aPct + bLab[i] * bPct)
    return `oklch(${mix[0]} ${Math.hypot(mix[1], mix[2])} ${((Math.atan2(mix[2], mix[1]) * 180) / Math.PI + 360) % 360})`
  })
  const linear = parseColorToLinear(text)
  return linear.map(linearToSrgb)
}

/** Resolves a brand seed in light (side 0) or dark (side 1) mode through ownLook + looks.css + token-bridge.css. */
export function resolveBrandTheme(brand, mode, sheets = loadSheets()) {
  const side = mode === 'dark' ? 1 : 0
  const vars = {
    ...sheets.defaultRoot,
    ...sheets.defaultSys,
    ...sheets.lookDefaults,
    ...sheets.lookRoles,
    ...(brand.sheet === 'tint' ? sheets.lookTint : {}),
    ...ownLook(brand.seedHex),
    ...sheets.bridgeRoot,
    ...sheets.bridgeMap,
  }
  const color = (token) => srgbToHex(resolveCssColor(vars, `var(${token})`, side))
  return {
    id: brand.id,
    name: brand.name,
    industry: brand.industry,
    archetype: brand.archetype,
    seedHex: brand.seedHex,
    sheet: brand.sheet,
    mode,
    tokens: {
      canvas: color('--ui-canvas'),
      surface: color('--ui-surface'),
      sunken: color('--ui-surface-sunken'),
      ink: color('--ui-ink'),
      muted: color('--ui-ink-muted'),
      faint: color('--ui-ink-faint'),
      accent: color('--ui-accent'),
      onAccent: color('--ui-on-accent'),
      accentText: color('--ui-accent-ink'),
      danger: color('--ui-danger-ink'),
      dangerTint: color('--ui-danger-tint'),
      warning: color('--ui-warning-ink'),
      warningTint: color('--ui-warning-tint'),
      success: color('--ui-success-ink'),
      successTint: color('--ui-success-tint'),
      info: color('--ui-info-ink'),
      infoTint: color('--ui-info-tint'),
      border: color('--ui-border-strong'),
      focus: color('--ui-focus'),
    },
  }
}

const round2 = (n) => Math.round(n * 100) / 100

/** Evaluates all fail-closed WCAG 2.1 + APCA Lc gates on one resolved theme. */
export function evaluateThemeGates(theme) {
  const t = theme.tokens
  const bodySurfaceWcag = wcagContrast(t.ink, t.surface)
  const bodyCanvasWcag = wcagContrast(t.ink, t.canvas)
  const bodySurfaceApca = Math.abs(apcaContrast(t.ink, t.surface))
  const bodyCanvasApca = Math.abs(apcaContrast(t.ink, t.canvas))
  const mutedSurfaceWcag = wcagContrast(t.muted, t.surface)
  const mutedCanvasWcag = wcagContrast(t.muted, t.canvas)
  const accentBtnWcag = wcagContrast(t.onAccent, t.accent)
  const accentTextWcag = wcagContrast(t.accentText, t.surface)
  const borderWcag = wcagContrast(t.border, t.surface)
  const focusWcag = wcagContrast(t.focus, t.surface)

  const statusPairs = [
    ['danger-on-surface', t.danger, t.surface],
    ['danger-on-tint', t.danger, t.dangerTint],
    ['warning-on-surface', t.warning, t.surface],
    ['warning-on-tint', t.warning, t.warningTint],
    ['success-on-surface', t.success, t.surface],
    ['success-on-tint', t.success, t.successTint],
    ['info-on-surface', t.info, t.surface],
    ['info-on-tint', t.info, t.infoTint],
  ]

  const failures = []
  const check = (gate, actual, min, unit) => {
    if (actual < min) {
      failures.push({
        brand: theme.id,
        mode: theme.mode,
        gate,
        actual: round2(actual),
        min,
        unit,
      })
    }
  }

  check('body-on-surface-wcag', bodySurfaceWcag, THRESHOLDS.bodyWcag, 'wcag')
  check('body-on-canvas-wcag', bodyCanvasWcag, THRESHOLDS.bodyWcag, 'wcag')
  check('body-on-surface-apca', bodySurfaceApca, THRESHOLDS.bodyApcaLc, 'apca-lc')
  check('body-on-canvas-apca', bodyCanvasApca, THRESHOLDS.bodyApcaLc, 'apca-lc')
  check('muted-on-surface-wcag', mutedSurfaceWcag, THRESHOLDS.mutedWcag, 'wcag')
  check('muted-on-canvas-wcag', mutedCanvasWcag, THRESHOLDS.mutedWcag, 'wcag')
  check('on-accent-on-accent-wcag', accentBtnWcag, THRESHOLDS.accentWcag, 'wcag')
  check('accent-text-on-surface-wcag', accentTextWcag, THRESHOLDS.accentWcag, 'wcag')
  check('border-on-surface-wcag', borderWcag, THRESHOLDS.borderWcag, 'wcag')
  check('focus-on-surface-wcag', focusWcag, THRESHOLDS.focusWcag, 'wcag')

  let minStatusContrast = Infinity
  for (const [name, fg, bg] of statusPairs) {
    const r = wcagContrast(fg, bg)
    if (r < minStatusContrast) minStatusContrast = r
    check(`${name}-wcag`, r, THRESHOLDS.statusWcag, 'wcag')
  }

  return {
    ok: failures.length === 0,
    failures,
    metrics: {
      bodyContrast: Math.min(bodySurfaceWcag, bodyCanvasWcag),
      bodyApcaLc: Math.min(bodySurfaceApca, bodyCanvasApca),
      mutedContrast: Math.min(mutedSurfaceWcag, mutedCanvasWcag),
      accentContrast: Math.min(accentBtnWcag, accentTextWcag),
      statusContrast: minStatusContrast,
      borderContrast: borderWcag,
      focusContrast: focusWcag,
    },
  }
}

/** Runs the full 50-brand x 2-mode (100-theme) crucible + token bridge static audit. */
export function runCrucible({ plantedBreak = false, brands = BRAND_SEEDS_50 } = {}) {
  const started = performance.now()
  const sheets = loadSheets()
  const tokenBridge = auditTokenBridge(sheets)

  const results = []
  for (const brand of brands) {
    for (const mode of ['light', 'dark']) {
      const theme = resolveBrandTheme(brand, mode, sheets)
      results.push({ theme, eval: evaluateThemeGates(theme) })
    }
  }

  if (plantedBreak) {
    results.push({
      theme: PLANTED_BREAK_BRAND,
      eval: evaluateThemeGates(PLANTED_BREAK_BRAND),
    })
  }

  const failures = results.flatMap((r) => r.eval.failures)
  if (!tokenBridge.ok) {
    for (const u of tokenBridge.unresolvedVars) failures.push({ brand: 'token-bridge', mode: 'static', gate: 'unresolved-var', detail: u })
    for (const c of tokenBridge.cycles) failures.push({ brand: 'token-bridge', mode: 'static', gate: 'var-cycle', detail: c })
    if (tokenBridge.offScaleCount > 0) failures.push({ brand: 'token-bridge', mode: 'static', gate: 'off-scale', actual: tokenBridge.offScaleCount, min: 0 })
    if (tokenBridge.rawPxCount > 0) failures.push({ brand: 'token-bridge', mode: 'static', gate: 'raw-px', actual: tokenBridge.rawPxCount, min: 0 })
    if (tokenBridge.rawColorCount > 0) failures.push({ brand: 'token-bridge', mode: 'static', gate: 'raw-color', actual: tokenBridge.rawColorCount, min: 0 })
  }

  const passedThemes = results.filter((r) => r.eval.ok).length
  const failedThemes = results.length - passedThemes
  const minOf = (key) => round2(Math.min(...results.map((r) => r.eval.metrics[key])))
  const durationMs = Math.max(1, Math.round(performance.now() - started))

  return {
    schema: 'bos.brand-crucible/1',
    plantedBreak,
    brands: brands.length,
    themes: results.length,
    passed: passedThemes,
    failed: failedThemes,
    ok: failedThemes === 0 && tokenBridge.ok,
    minBodyContrast: minOf('bodyContrast'),
    minBodyApcaLc: minOf('bodyApcaLc'),
    minMutedContrast: minOf('mutedContrast'),
    minAccentContrast: minOf('accentContrast'),
    minStatusContrast: minOf('statusContrast'),
    minBorderContrast: minOf('borderContrast'),
    minFocusContrast: minOf('focusContrast'),
    tokenBridge,
    durationMs,
    failures,
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = new Set(process.argv.slice(2))
  const json = args.has('--json')
  const plantedBreak = args.has('--self-test-planted-break')
  const receipt = runCrucible({ plantedBreak })

  if (json) {
    console.log(JSON.stringify(receipt, null, 2))
  } else {
    const status = receipt.ok ? 'PASS' : 'FAIL'
    console.log(
      `${status} ${receipt.schema}: ${receipt.passed}/${receipt.themes} themes (${receipt.brands} brands) | ` +
        `minBody=${receipt.minBodyContrast}:1 (APCA |Lc|=${receipt.minBodyApcaLc}) | ` +
        `minMuted=${receipt.minMutedContrast}:1 | minAccent=${receipt.minAccentContrast}:1 | ` +
        `minBorder=${receipt.minBorderContrast}:1 | minFocus=${receipt.minFocusContrast}:1 | ` +
        `bridge=${receipt.tokenBridge.totalUiTokens} tokens (ok=${receipt.tokenBridge.ok}) | ${receipt.durationMs}ms`,
    )
    if (receipt.failures.length) {
      for (const f of receipt.failures.slice(0, 12)) {
        console.error(`  FAIL [${f.brand}/${f.mode}] ${f.gate}: ${f.actual ?? f.detail}${f.min !== undefined ? ` (< ${f.min})` : ''}`)
      }
    }
  }

  if (!receipt.ok) process.exitCode = 1
}
