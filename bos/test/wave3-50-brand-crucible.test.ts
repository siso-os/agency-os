// Wave 3 proof suite: verifies the --sys-* <-> --ui-* CSS token bridge (zero off-scale literals, zero cycles,
// zero undefined references) and runs the deterministic 50-brand / 100-theme WCAG 2.1 + APCA Lc skinning crucible,
// including a planted low-contrast self-test proving fail-closed exit 1.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BRAND_SEEDS_50,
  PLANTED_BREAK_BRAND,
  THRESHOLDS,
  apcaContrast,
  auditTokenBridge,
  evaluateThemeGates,
  resolveBrandTheme,
  runCrucible,
  wcagContrast,
} from '../bin/crucible-50-brands.mjs'
import { onScale } from '../bin/one-scale.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const CRUCIBLE_BIN = fileURLToPath(new URL('../bin/crucible-50-brands.mjs', import.meta.url))
const BRIDGE_CSS_PATH = fileURLToPath(new URL('../src/frame/token-bridge.css', import.meta.url))

describe('--sys-* <-> --ui-* CSS token bridge', () => {
  it('passes one-scale.mjs with 0 off-scale literals and 0 raw px or raw colour literals', () => {
    const css = readFileSync(BRIDGE_CSS_PATH, 'utf8')
    const { off } = onScale(css) as { off: unknown[] }
    expect(off).toEqual([])

    const audit = auditTokenBridge()
    expect(audit.ok).toBe(true)
    expect(audit.offScaleCount).toBe(0)
    expect(audit.rawPxCount).toBe(0)
    expect(audit.rawColorCount).toBe(0)
    expect(audit.unresolvedVars).toEqual([])
    expect(audit.cycles).toEqual([])
    expect(audit.totalUiTokens).toBeGreaterThanOrEqual(60)
  })

  it('bridges surface, ink, accent, border, status, type, radius and space tokens onto --sys-*', () => {
    const css = readFileSync(BRIDGE_CSS_PATH, 'utf8')
    const requiredMappings = [
      '--ui-canvas: var(--sys-canvas);',
      '--ui-surface: var(--sys-surface);',
      '--ui-ink: var(--sys-ink);',
      '--ui-ink-muted: var(--sys-ink-muted);',
      '--ui-accent: var(--sys-action);',
      '--ui-on-accent: var(--sys-ink-on-action);',
      '--ui-border: var(--sys-line);',
      '--ui-border-strong: var(--sys-line-strong);',
      '--ui-focus: var(--sys-focus);',
      '--ui-danger: var(--sys-crit);',
      '--ui-warning: var(--sys-warn);',
      '--ui-success: var(--sys-ok);',
      '--ui-radius-surface: var(--sys-radius-surface);',
      '--ui-space-4: var(--sys-space-4);',
      '--ui-font-body: var(--sys-font-body);',
      '--ui-text-md: var(--sys-text-md);',
    ]
    for (const line of requiredMappings) expect(css).toContain(line)
  })
})

describe('WCAG 2.1 and APCA Lc contrast math', () => {
  it('computes known reference anchors accurately', () => {
    expect(wcagContrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(wcagContrast('#cccccc', '#ffffff')).toBeLessThan(2)
    expect(Math.abs(apcaContrast('#000000', '#ffffff'))).toBeGreaterThan(100)
    expect(Math.abs(apcaContrast('#ffffff', '#000000'))).toBeGreaterThan(100)
    expect(Math.abs(apcaContrast('#cccccc', '#ffffff'))).toBeLessThan(30)
  })
})

describe('50-brand / 100-theme skinning crucible', () => {
  it('defines 50 unique white-label SME seeds across diverse industries and sheets', () => {
    expect(BRAND_SEEDS_50).toHaveLength(50)
    const ids = new Set(BRAND_SEEDS_50.map((b: { id: string }) => b.id))
    expect(ids.size).toBe(50)
    const industries = new Set(BRAND_SEEDS_50.map((b: { industry: string }) => b.industry))
    expect(industries.size).toBeGreaterThanOrEqual(7)
    const sheets = new Set(BRAND_SEEDS_50.map((b: { sheet: string }) => b.sheet))
    expect(sheets).toEqual(new Set(['white', 'tint']))
  })

  it('passes 100/100 themes across WCAG AA + APCA Lc gates in under 3s', () => {
    const receipt = runCrucible()
    expect(receipt.schema).toBe('bos.brand-crucible/1')
    expect(receipt.ok).toBe(true)
    expect(receipt.brands).toBe(50)
    expect(receipt.themes).toBe(100)
    expect(receipt.passed).toBe(100)
    expect(receipt.failed).toBe(0)
    expect(receipt.failures).toEqual([])
    expect(receipt.minBodyContrast).toBeGreaterThanOrEqual(THRESHOLDS.bodyWcag)
    expect(receipt.minBodyApcaLc).toBeGreaterThanOrEqual(THRESHOLDS.bodyApcaLc)
    expect(receipt.minMutedContrast).toBeGreaterThanOrEqual(THRESHOLDS.mutedWcag)
    expect(receipt.minAccentContrast).toBeGreaterThanOrEqual(THRESHOLDS.accentWcag)
    expect(receipt.minBorderContrast).toBeGreaterThanOrEqual(THRESHOLDS.borderWcag)
    expect(receipt.minFocusContrast).toBeGreaterThanOrEqual(THRESHOLDS.focusWcag)
    expect(receipt.tokenBridge.ok).toBe(true)
    expect(receipt.durationMs).toBeLessThan(3000)

    const sampleLight = resolveBrandTheme(BRAND_SEEDS_50[0], 'light')
    const sampleDark = resolveBrandTheme(BRAND_SEEDS_50[0], 'dark')
    expect(sampleLight.tokens.surface).not.toBe(sampleDark.tokens.surface)
    expect(sampleLight.tokens.ink).not.toBe(sampleDark.tokens.ink)
  })

  it('emits deterministic bos.brand-crucible/1 JSON via CLI', () => {
    const raw = execFileSync(process.execPath, [CRUCIBLE_BIN, '--json'], { cwd: ROOT, encoding: 'utf8' })
    const receipt = JSON.parse(raw)
    expect(receipt.schema).toBe('bos.brand-crucible/1')
    expect(receipt.brands).toBe(50)
    expect(receipt.themes).toBe(100)
    expect(receipt.passed).toBe(100)
    expect(receipt.failed).toBe(0)
    expect(receipt.ok).toBe(true)
    expect(receipt.durationMs).toBeLessThan(3000)
  })

  it('fails closed (exit 1) when --self-test-planted-break injects a low-contrast brand', () => {
    const evalFault = evaluateThemeGates(PLANTED_BREAK_BRAND)
    expect(evalFault.ok).toBe(false)
    expect(evalFault.failures.length).toBeGreaterThan(0)

    const run = spawnSync(process.execPath, [CRUCIBLE_BIN, '--self-test-planted-break', '--json'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    expect(run.status).toBe(1)
    const receipt = JSON.parse(run.stdout)
    expect(receipt.schema).toBe('bos.brand-crucible/1')
    expect(receipt.plantedBreak).toBe(true)
    expect(receipt.ok).toBe(false)
    expect(receipt.failed).toBeGreaterThan(0)
    expect(receipt.minBodyContrast).toBeLessThan(THRESHOLDS.bodyWcag)
    expect(receipt.minBodyApcaLc).toBeLessThan(THRESHOLDS.bodyApcaLc)
  })
})
