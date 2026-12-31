// origin: SISO component library, revision 28ce326f2ae7 packages/ui/packages/siso-charts/src/palettes.ts (siso-vendor siso:area-chart, 2026-11-07)
// uihub: siso:charts
// Colour sets as options. A chart's colours are a ChartConfig entry per series ({ label, colors: { light, dark } }); one
// colour is a flat series, several make a gradient across the series (that is the "rainbow"). Pick a set by name, or pass
// your own list to makeConfig.
import type { ChartConfig } from "./ui/chart"

export type SeriesColor = { light: string[]; dark: string[] }

export const palettes = {
  // red/green pair: first series up, second down
  "green-red": [{ light: ["var(--sys-ok)"], dark: ["var(--sys-ok)"] }, { light: ["var(--sys-crit)"], dark: ["var(--sys-crit)"] }],
  violet: [{ light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }, { light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }, { light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }],
  ocean: [{ light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }, { light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }, { light: ["var(--sys-info)"], dark: ["var(--sys-info)"] }],
  sunset: [{ light: ["var(--sys-action)"], dark: ["var(--sys-action)"] }, { light: ["var(--sys-crit)"], dark: ["var(--sys-crit)"] }, { light: ["var(--sys-action)"], dark: ["var(--sys-warn)"] }],
  // one gradient per series, across the whole spectrum
  rainbow: [
    { light: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)", "var(--sys-series-4)", "var(--sys-series-5)"], dark: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)", "var(--sys-series-4)", "var(--sys-series-5)"] },
    { light: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)", "var(--sys-series-4)", "var(--sys-series-5)"], dark: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)", "var(--sys-series-4)", "var(--sys-series-5)"] },
  ],
  aurora: [
    { light: ["color-mix(in oklab, var(--sys-info) 16%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 58%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 100%, var(--sys-surface))"], dark: ["color-mix(in oklab, var(--sys-info) 16%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 58%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 100%, var(--sys-surface))"] },
    { light: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)"], dark: ["var(--sys-series-1)", "var(--sys-series-2)", "var(--sys-series-3)"] },
  ],
  mono: [{ light: ["var(--sys-ink)"], dark: ["var(--sys-surface)"] }, { light: ["var(--sys-ink-muted)"], dark: ["var(--sys-ink-muted)"] }, { light: ["var(--sys-line)"], dark: ["var(--sys-ink)"] }],
} satisfies Record<string, SeriesColor[]>

export type PaletteName = keyof typeof palettes

const title = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase())

/** Build the ChartConfig for the given series keys: a palette name (cycled over the keys) or your own list of colours. */
export function makeConfig(keys: string[], palette: PaletteName | SeriesColor[] = "ocean", labels: Record<string, string> = {}): ChartConfig {
  const set = typeof palette === "string" ? palettes[palette] : palette
  return Object.fromEntries(keys.map((k, i) => [k, { label: labels[k] ?? title(k), colors: set[i % set.length] }])) as ChartConfig
}
