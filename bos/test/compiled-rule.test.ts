// @vitest-environment jsdom
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { canonicalJSON, compileRule, verifyCompiledRule } from '../bin/compile-rule.mjs'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Rule, Table } from '../workspace/src/base/model.ts'
import type { CompiledRule } from '../workspace/src/rules/kinds.ts'
import { due, isWhole, run } from '../workspace/src/rules/run.ts'

const trace = { schema: 'agency-os.rule-trace/1', synthetic: true, reviewed: true }
const status = {
  ...trace, ruleId: 'status-note',
  cases: ['todo', 'doing', 'done'].flatMap(state => ['sample-1', 'sample-2'].map(name =>
    ({ branch: state, input: { name, state }, output: `${name} — ${state}` }))),
}
const cash = {
  ...trace, ruleId: 'cash-invoice-delta',
  cases: ([
    ['short', 1, 3, -2], ['short', 3, 8, -5], ['matched', 4, 4, 0],
    ['matched', 7, 7, 0], ['over', 9, 8, 1], ['over', 12, 9, 3],
  ] as const).map(([branch, cashMinor, invoiceMinor, delta]) =>
    ({ branch, input: { cashMinor, invoiceMinor }, output: `Cash − invoice = ${delta} minor units` })),
}
const time = Date.UTC(2026, 11, 26, 12)
beforeEach(() => { vi.useFakeTimers({ now: time }) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const table: Table = { id: 'samples', name: 'Samples', one: 'Sample', icon: 'List', order: 1, by: 'me', at: 0, views: [], fields: [
  { id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'choice' },
  { id: 'cashMinor', name: 'Cash', type: 'number' }, { id: 'invoiceMinor', name: 'Invoice', type: 'number' },
  { id: 'note', name: 'Note', type: 'long' },
] }
const row = (id: string, values: Row['values']): Row => ({
  id, table: table.id, order: 1, by: 'me', at: time - 60_000, made: time - 60_000,
  values: { name: 'sample-99', state: 'doing', note: 'before', ...values },
})

function setup(program: CompiledRule | string, input: Row['values'] = {}) {
  const rule: Rule = {
    id: 'draft', on: true, by: 'me', at: 0, since: 0, when: { is: 'added', table: table.id }, tests: [],
    ...(typeof program === 'string' ? { then: [{ do: 'set', id: 'note', field: 'note', value: program }] } : { compiled: program, then: [] }),
  }
  const box = new Box(memorySource(), { ...bare(), rule: [rule], table: [table], row: [row('target', input), row('other', {})] })
  const fire = due(box).find(one => one.on?.id === 'target')!
  return { box, fire }
}

it.each([
  { trace: status, input: { state: 'todo' }, branch: 'todo', note: 'sample-99 — todo' },
  { trace: status, input: { state: 'doing' }, branch: 'doing', note: 'sample-99 — doing' },
  { trace: status, input: { state: 'done' }, branch: 'done', note: 'sample-99 — done' },
  { trace: cash, input: { cashMinor: 0, invoiceMinor: 321 }, branch: 'short', note: 'Cash − invoice = -321 minor units' },
  { trace: cash, input: { cashMinor: 902, invoiceMinor: 902 }, branch: 'matched', note: 'Cash − invoice = 0 minor units' },
  { trace: cash, input: { cashMinor: 999, invoiceMinor: 11 }, branch: 'over', note: 'Cash − invoice = 988 minor units' },
])('replays the held-out $branch branch exactly once, like a regular set', ({ trace, input, branch, note }) => {
  const compiled = JSON.parse(JSON.stringify(compileRule(trace)))
  expect(verifyCompiledRule(compiled).ruleId).toBe(trace.ruleId)
  expect(JSON.stringify(compiled)).not.toMatch(/sample-|cases|output|reviewed|trace|minor units/)
  const control = setup(note, input), { box, fire } = setup(compiled, input)
  run(control.box, control.fire)
  const untouched = structuredClone(box.one('row', 'other'))
  const fetch = vi.fn(), sends = vi.fn()
  vi.stubGlobal('fetch', fetch)
  expect(isWhole(box, fire.rule)).toBe(true)
  expect(run(box, fire, 'en', sends)).toEqual({ status: 'done', branch })
  expect(run(box, fire)).toEqual({ status: 'already_ran' })
  expect(box.one('row', 'target')).toEqual({ ...row('target', input), at: time, values: { ...row('target', input).values, note } })
  expect(box.one('row', 'other')).toEqual(untouched)
  expect(box.all('row')).toEqual(control.box.all('row'))
  expect(box.all('ran')).toEqual(control.box.all('ran'))
  expect(box.changes.map(one => one.of)).toEqual(['row', 'ran'])
  expect(box.all('job')).toHaveLength(0)
  expect(fetch).not.toHaveBeenCalled()
  expect(sends).not.toHaveBeenCalled()
})

it('rejects memorized answers, duplicates, unresolved decisions and incomplete or unreviewed traces', () => {
  const first = status.cases[0]!
  expect(() => compileRule({ ...status, cases: status.cases.map(one => ({ ...one, output: first.output })) })).toThrow('REJECT_NONDETERMINISTIC_OUTPUT')
  expect(() => compileRule({ ...cash, cases: cash.cases.slice(2) })).toThrow('REJECT_INCOMPLETE_COVERAGE')
  expect(() => compileRule({ ...status, cases: [first, first, ...status.cases.slice(2)] })).toThrow('REJECT_INCOMPLETE_COVERAGE')
  expect(() => compileRule({ ...status, cases: [...status.cases, { ...first, branch: 'ask' }] })).toThrow('REJECT_UNRESOLVED_BRANCH')
  for (const change of [{ reviewed: false }, { synthetic: false }, { transcript: 'sample' }, { cases: [{ ...first, decision: null }] }])
    expect(() => compileRule({ ...status, ...change })).toThrow('REJECT_TRACE')
})

it.each(['opVersion', 'schemaVersion', 'policyVersion', 'sealSha256', 'branches', 'ops', 'inputSchema', 'schema'])(
  'rejects incompatible %s before even recording a run, including re-sealed changes', key => {
    const { sealSha256, ...body } = compileRule(status)
    const changes: Record<string, unknown> = {
      branches: body.branches.slice(1), ops: [{ do: 'set', field: 'note', value: 'sample-1 — todo' }],
      inputSchema: { name: 'number' }, schema: 'agency-os.compiled-rule/2',
    }
    if (key !== 'sealSha256') body[key] = changes[key] ?? 2
    const modified = { ...body, sealSha256: key === 'sealSha256' ? '0'.repeat(64) : createHash('sha256').update(canonicalJSON(body)).digest('hex') }
    expect(modified.sealSha256).not.toBe(sealSha256)
    expect(() => verifyCompiledRule(modified)).toThrow('REJECT_COMPILED_RULE')
    const { box, fire } = setup(modified)
    expect(isWhole(box, fire.rule)).toBe(false)
    expect(run(box, fire)).toEqual({ status: 'rejected' })
    expect(box.changes).toEqual([])
  })

it('reads the current row and escalates unknown branches or invalid amounts without writing anything', () => {
  for (const [spec, input] of [[status, { state: 'blocked' }], [cash, { cashMinor: 2.5, invoiceMinor: 42 }], [cash, {}]] as const) {
    const { box, fire } = setup(compileRule(spec), input)
    expect(run(box, { ...fire, row: row('target', { state: 'done' }) })).toEqual({ status: 'needs_decision' })
    expect(box.changes).toEqual([])
    expect(box.all('ran')).toEqual([])
  }
})

it('denies a different or revoked principal and never substitutes the recorded owner', () => {
  const { box, fire } = setup(compileRule(status))
  box.me = 'absent'
  expect(run(box, fire)).toEqual({ status: 'denied' })
  box.me = 'me'
  box.patch('person', 'me', { left: time })
  expect(run(box, fire)).toEqual({ status: 'denied' })
  expect(box.changes.map(one => one.of)).toEqual(['person'])
})

it('attributes the write to the current owner and rejects a stale trigger after its rule is disabled', () => {
  const { box, fire } = setup(compileRule(status))
  box.put('person', { ...box.one('person', 'me')!, id: 'second' })
  box.me = 'second'
  expect(run(box, fire)?.status).toBe('done')
  expect(box.one('row', 'target')?.by).toBe('second')
  const pending = due(box)[0]!
  box.patch('rule', 'draft', { on: false })
  expect(run(box, pending)?.status).toBe('denied')
  expect(box.one('row', 'other')?.values.note).toBe('before')
  expect(box.all('ran')).toHaveLength(1)
})

it('rechecks permission at the write boundary after branch selection', () => {
  const { box, fire } = setup(compileRule(status))
  const quietly = box.quietly.bind(box)
  vi.spyOn(box, 'quietly').mockImplementationOnce(write => {
    box.me = 'absent'
    quietly(write)
  })
  expect(run(box, fire)).toEqual({ status: 'denied' })
  expect(box.changes).toEqual([])
})

it('does not let an unsealed legacy job ride along with an admitted rule', () => {
  const { box, fire } = setup(compileRule(status))
  fire.rule.then.push({ id: 'ask', do: 'job', agent: 'sample', words: 'sample' })
  expect(run(box, fire)).toEqual({ status: 'rejected' })
  expect(box.changes).toEqual([])
})
