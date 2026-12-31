// origin: packages/ui/ours/checks-panel/rules.ts (adapted for control/checks-panel with per-check fix action)
// Pure rule-driven pre-commit checks evaluator: block vs warn severity, source attribution, and fix hints.

export type CheckSeverity = 'block' | 'warn'

export interface CheckRule {
  code: string
  severity: CheckSeverity
  /** Rule message; supports {var} placeholders. */
  text: string
  /** Where this rule comes from (policy, stock count, tax law, etc.). */
  source?: string
  /** Short plain-language fix label (e.g. "Adjust qty", "Add tax code"). */
  fixLabel?: string
}

export interface CheckFinding {
  code: string
  severity: CheckSeverity
  text: string
  source?: string
  fixLabel?: string
}

export interface ChecksResult {
  /** True only when zero block findings fired (warnings are allowed and shown). */
  ok: boolean
  blocks: CheckFinding[]
  warnings: CheckFinding[]
}

export type CheckVars = Record<string, string | number>
export type CheckTest<C> = (ctx: C) => boolean | CheckVars

export function formatFinding(rule: CheckRule, vars: CheckVars = {}): CheckFinding {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (whole, k: string) => (k in vars ? String(vars[k]) : whole))
  return {
    code: rule.code,
    severity: rule.severity,
    text: fill(rule.text),
    ...(rule.source ? { source: rule.source } : {}),
    ...(rule.fixLabel ? { fixLabel: rule.fixLabel } : {}),
  }
}

export function evaluateChecks<C>(
  rules: readonly CheckRule[],
  ctx: C,
  tests: Record<string, CheckTest<C>>,
): ChecksResult {
  const blocks: CheckFinding[] = []
  const warnings: CheckFinding[] = []
  for (const rule of rules) {
    const test = tests[rule.code]
    if (!test) continue
    const hit = test(ctx)
    if (!hit) continue
    const f = formatFinding(rule, typeof hit === 'object' ? hit : {})
    if (rule.severity === 'block') blocks.push(f)
    else warnings.push(f)
  }
  return { ok: blocks.length === 0, blocks, warnings }
}
