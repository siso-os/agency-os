// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { Field } from '../src/field/field.tsx'

test('a correction replaces the hint and clears as soon as the form accepts the value', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const draw = (error?: string, help?: string) => act(() => root.render(
    <Field required label="Email" help={help} error={error}>{props => <input {...props}/>}</Field>
  ))
  try {
    draw(undefined, 'Work email')
    const input = host.querySelector('input')!
    const message = () => document.getElementById(input.getAttribute('aria-describedby')!)?.textContent
    expect(host.querySelector('label')?.control).toBe(input)
    expect(message()).toBe('Work email')
    input.focus()
    draw('Complete the address', 'Work email')
    expect(host.querySelector('[role=alert]')?.textContent).toBe('Complete the address')
    expect(message()).toBe('Complete the address')
    expect(host.textContent).not.toContain('Work email')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    draw('', 'Work email')
    expect(document.activeElement).toBe(input)
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    expect(host.querySelector('[role=alert]')).toBeNull()
    expect(message()).toBe('Work email')
    draw()
    expect(input.hasAttribute('aria-describedby')).toBe(false)
  } finally { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() }
})
