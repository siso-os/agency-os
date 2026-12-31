#!/usr/bin/env node
// Factory only. node bos/bin/compile-rule.mjs compile trace.json > rule.json
//               node bos/bin/compile-rule.mjs verify rule.json
// Trace cases are {branch, input, output}. No templates, source, client identifiers or captured decisions.
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { draftNote, rulePlan } from '../workspace/src/rules/kinds.ts'

/** @param {unknown} value */
export const canonicalJSON = value => JSON.stringify(value, (_, item) =>
  item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    : item)

/** @param {unknown} value @param {string[]} keys @returns {value is Record<string, unknown>} */
export function exact(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

/** @param {import('../workspace/src/rules/kinds.ts').RulePlan} plan */
function sealed(plan) {
  return { ...plan, sealSha256: createHash('sha256').update(canonicalJSON(plan)).digest('hex') }
}

/** Reconstruct the whole supported program, even when someone has recomputed the supplied seal.
 * @param {unknown} artifact */
export function verifyCompiledRule(artifact) {
  const plan = rulePlan(artifact && typeof artifact === 'object' && 'ruleId' in artifact && artifact.ruleId)
  if (!plan || canonicalJSON(artifact) !== canonicalJSON(sealed(plan))) throw Error('REJECT_COMPILED_RULE')
  return plan
}

/** @param {unknown} trace */
export function compileRule(trace) {
  if (!exact(trace, ['schema', 'ruleId', 'synthetic', 'reviewed', 'cases'])
    || trace.schema !== 'agency-os.rule-trace/1' || trace.synthetic !== true || trace.reviewed !== true
    || !Array.isArray(trace.cases)) throw Error('REJECT_TRACE')
  const plan = rulePlan(trace.ruleId)
  if (!plan) throw Error('REJECT_UNKNOWN_RULE')

  const fields = Object.keys(plan.inputSchema)
  /** @typedef {{ branch: string, input: Record<string, unknown>, output: string }} Sample */
  /** @type {Sample[]} */
  const reviewed = []
  for (const sample of trace.cases) {
    if (!exact(sample, ['branch', 'input', 'output']) || !exact(sample.input, fields)
      || (plan.ruleId === 'status-note' && (typeof sample.input.name !== 'string' || !/^sample-[0-9]{1,6}$/.test(sample.input.name)))) throw Error('REJECT_TRACE')
    const result = draftNote(plan, sample.input)
    if (!result || result.branch !== sample.branch) throw Error('REJECT_UNRESOLVED_BRANCH')
    if (result.note !== sample.output) throw Error('REJECT_NONDETERMINISTIC_OUTPUT')
    reviewed.push({ branch: result.branch, input: sample.input, output: result.note })
  }
  // Repeating the same recording is not evidence. Exercise each binding and vary the result
  // within each branch, except for equality where every correct difference is zero.
  for (const branch of plan.branches) {
    const cases = reviewed.filter(sample => sample.branch === branch)
    /** @param {(sample: Sample) => unknown} read */
    const varies = read => new Set(cases.map(read)).size >= 2
    if (!fields.every(key => key === 'state' || varies(sample => sample.input[key]))
      || (branch !== 'matched' && !varies(sample => sample.output))) throw Error('REJECT_INCOMPLETE_COVERAGE')
  }
  return sealed(plan)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [command, path] = process.argv.slice(2)
    if (!path || !['compile', 'verify'].includes(command)) throw Error('Usage: compile-rule.mjs compile|verify FILE')
    const value = JSON.parse(readFileSync(path, 'utf8'))
    const result = command === 'compile' ? compileRule(value) : { verified: true, ruleId: verifyCompiledRule(value).ruleId }
    console.log(canonicalJSON(result))
  } catch (error) {
    // A parse error can include the input. Never echo it.
    console.error(error instanceof Error && /^(REJECT_|Usage:)/.test(error.message) ? error.message : 'REJECT_INPUT')
    process.exitCode = 1
  }
}
