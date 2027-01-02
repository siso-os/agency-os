// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { act, type ComponentType, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Switch } from '../src/switch/switch.tsx'

type SwitchRowProps = {
  label: string
  checked: boolean
  disabled?: boolean
  name?: string
  value?: string
  onCheckedChange: (next: boolean) => void
  children?: ReactNode
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
// SwitchRow lives in bos: a partner may pin ui without bos, so load it only where bos is installed.
const SWITCH_ROW_FILE = join(ROOT, 'bos/src/parts/switch.tsx')
const SwitchRow: ComponentType<SwitchRowProps> | null = existsSync(SWITCH_ROW_FILE)
  ? ((await import(/* @vite-ignore */ pathToFileURL(SWITCH_ROW_FILE).href)) as { SwitchRow: ComponentType<SwitchRowProps> }).SwitchRow
  : null

let form: HTMLFormElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  form = document.body.appendChild(document.createElement('form'))
  root = createRoot(form)
})
afterEach(() => { act(() => root.unmount()); form.remove(); vi.unstubAllGlobals() })

test('both interfaces submit only enabled, checked choices and keep their own names', () => {
  const draw = (checked: boolean, disabled = false) => act(() => root.render(<>
    <Switch label="Daily" checked={checked} disabled={disabled} name="report" value="day" onCheckedChange={() => {}}/>
    {SwitchRow && <SwitchRow label="Weekly" checked={checked} disabled={disabled} name="report" value="week" onCheckedChange={() => {}}>Weekly</SwitchRow>}
  </>))
  draw(false)
  expect(new FormData(form).getAll('report')).toEqual([])
  draw(true)
  expect(new FormData(form).getAll('report')).toEqual(SwitchRow ? ['day', 'week'] : ['day'])
  expect(form.querySelectorAll('[role=switch]')).toHaveLength(SwitchRow ? 2 : 1)
  draw(true, true)
  expect(new FormData(form).getAll('report')).toEqual([])
})

test.skipIf(!SwitchRow)('one row click requests one change and only the accepted value enters FormData', () => {
  const Row = SwitchRow!
  const change = vi.fn()
  const draw = (checked: boolean) => act(() => root.render(
    <Row label="Summary" checked={checked} name="summary" onCheckedChange={change}>Summary</Row>
  ))
  draw(false)
  act(() => form.querySelector('label')!.click())
  expect(change).toHaveBeenCalledExactlyOnceWith(true)
  expect(new FormData(form).has('summary')).toBe(false)
  draw(true)
  expect(new FormData(form).get('summary')).toBe('on')
  expect(form.querySelector('button')?.getAttribute('aria-checked')).toBe('true')
})

test('the monorepo and a full release hold bos SwitchRow, so it is never skipped there', () => {
  if (existsSync(join(ROOT, 'bos', 'package.json'))) expect(SwitchRow).not.toBeNull()
})

test('a managed preference stays focusable, retains its value and never requests a write', () => {
  const change = vi.fn(), inputChange = vi.fn()
  act(() => root.render(<Switch name="weekly" label="Weekly" why="Managed" readOnly defaultChecked onChange={inputChange} onCheckedChange={change}/>))
  const input = form.querySelector('input')!
  input.focus()
  act(() => input.click())
  expect(document.activeElement).toBe(input)
  expect(input.checked).toBe(true)
  expect(input.getAttribute('aria-readonly')).toBe('true')
  expect(new FormData(form).get('weekly')).toBe('on')
  expect(change).not.toHaveBeenCalled()
  expect(inputChange).not.toHaveBeenCalled()
})

test('editable controls retain checkbox changes, form reset, external descriptions and custom labels', () => {
  const change = vi.fn(), inputChange = vi.fn()
  act(() => root.render(<Switch label="Daily" why="At noon" aria-label="Digest" aria-describedby="other" onChange={inputChange} onCheckedChange={change}/>))
  const input = form.querySelector('input')!
  act(() => input.click())
  expect(input.checked).toBe(true)
  expect(change).toHaveBeenCalledExactlyOnceWith(true)
  expect(inputChange).toHaveBeenCalledOnce()
  expect(input.getAttribute('aria-label')).toBe('Digest')
  expect(input.getAttribute('aria-describedby')?.split(' ')).toContain('other')
  expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(form.querySelector('small')!.id)
  act(() => form.reset())
  expect(input.checked).toBe(false)
})
