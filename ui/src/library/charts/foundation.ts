import { getLocale, intlLocale } from '../../i18n/i18n.ts'
// origin: SISO component library, revision 28ce326f2ae7 packages/ui/packages/siso-charts/src/foundation.ts (siso-vendor siso:range-area, 2026-11-07)
// uihub: siso:charts
// Independently authored SISO chart theme/formatting contract. No registry implementation.
export type ChartSurface = "dark" | "light"
export type ValueFormat = "number" | "compact" | "percent" | "currency" | ((value: number) => string)
export function chartTheme(surface: ChartSurface = "dark", accent = "var(--sys-action)") {
  const light = surface === "light"
  return { accent,
    bg: light ? "var(--sys-surface)" : "var(--sys-surface)",
    fg: light ? "var(--sys-ink)" : "var(--sys-ink)",
    muted: light ? "var(--sys-ink-muted)" : "var(--sys-ink-muted)",
    border: light ? "var(--sys-line)" : "var(--sys-line)",
    grid: light ? "var(--sys-line)" : "var(--sys-ink)", tooltipBg: light ? "var(--sys-surface)" : "var(--sys-ink)",
  }
}
export function createFormatter(mode: ValueFormat = "number"): (value: number) => string {
  if (typeof mode === "function") return mode
  const options: Intl.NumberFormatOptions = mode === "currency" ? { style: "currency", currency: "USD", maximumFractionDigits: 2 }
    : mode === "percent" ? { style: "percent", maximumFractionDigits: 1 }
    : mode === "compact" ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 }
  const format = new Intl.NumberFormat(intlLocale(getLocale()), options)
  return (value) => Number.isFinite(value) ? format.format(value) : "—"
}
