// One page of the app in front of somebody, for a test: it follows the address, and is pressed and typed in by what a person reads on it.
import { act, createElement as h, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { BoxContext, type Box } from '../workspace/src/base/box.ts'

const names = (one: Element): string => {
  const by = one.getAttribute('aria-label') ?? (one.id ? document.querySelector(`label[for="${CSS.escape(one.id)}"]`)?.textContent : undefined)
  return (by ?? one.textContent ?? '').replace(/\s+/g, ' ').trim()
}
const words = (one: Element | null) => (one?.textContent ?? '').replace(/\s+/g, ' ').trim()
export interface Screen {
  text: () => string; /** What is said about something that is wrong. */ alerts: () => string[]; /** Goes to an address, as a link would. */ open: (...at: string[]) => Promise<void>; at: () => string
  press: (name: string | RegExp, n?: number) => Promise<void>; type: (label: string | RegExp, text: string) => Promise<void>; has: (name: string | RegExp) => boolean; field: (label: string | RegExp) => HTMLInputElement; settle: () => Promise<void>; /** What the app says in passing. That part of the page is fetched late, so it is waited for. */ told: (text: string) => Promise<void>; close: () => void; host: HTMLElement
}
const opened: Screen[] = []
export const closeAll = () => { for (const one of opened.splice(0)) one.close() }
export async function screen(box: Box, Page: ComponentType<{ path: string[] }>, ...start: string[]): Promise<Screen> {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  CSS.escape ??= (text: string) => text.replace(/[^\w-]/g, (one) => `\\${one}`)
  const host = document.createElement('div'); host.className = 'ws-main'; document.body.append(host)
  const root: Root = createRoot(host), path = () => location.hash.replace(/^#\//, '').split('/').slice(1).map(decodeURIComponent)
  const draw = () => root.render(h(BoxContext.Provider, { value: box }, h(ToastProvider, null, h(Page, { path: path() }))))
  const settle = async () => { await act(async () => { for (let n = 0; n < 8; n += 1) { await new Promise((done) => setTimeout(done, 0)); await box.settled() } }) }
  const heard = () => act(() => draw()), find = (all: string, name: string | RegExp) => [...document.querySelectorAll(all)].filter((one) => { const is = names(one); return typeof name === 'string' ? is === name : name.test(is) })
  const at = async (...to: string[]) => { location.hash = `#/${to.map(encodeURIComponent).join('/')}`; await settle(); heard(); await settle() }
  addEventListener('hashchange', heard)
  const one: Screen = {
    host, settle, open: at, at: () => location.hash, text: () => words(host), alerts: () => [...document.querySelectorAll('[role="alert"], [data-slot="field-error"], .ds-foot p')].map(words).filter(Boolean),
    has: (name) => find('button, a[href]', name).length > 0,
    press: async (name, n = 0) => {
      const found = find('button, a[href], [role="menuitem"], [role="switch"]', name)[n] as HTMLElement | undefined
      if (!found) throw new Error(`Nothing to press called ${name}. There is: ${[...document.querySelectorAll('button, a[href], [role="menuitem"]')].map(names).join(' | ')}`)
      if ((found as HTMLButtonElement).disabled) throw new Error(`${name} cannot be pressed`)
      await act(async () => { found.click(); await Promise.resolve() })
      if (found instanceof HTMLAnchorElement && found.getAttribute('href')?.startsWith('#')) location.hash = found.getAttribute('href')!
      await settle()
    },
    field: (label) => { const found = find('input, textarea', label)[0] as HTMLInputElement | undefined; if (!found) throw new Error(`No field called ${label}. There is: ${[...document.querySelectorAll('input, textarea')].map(names).join(' | ')}`); return found },
    type: async (label, text) => { const found = one.field(label); await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(found, text); found.dispatchEvent(new Event('input', { bubbles: true })); await Promise.resolve() }) },
    told: async (text) => { for (let n = 0; n < 300 && !document.body.textContent?.includes(text); n += 1) await act(async () => { await new Promise((done) => setTimeout(done, 10)) }); if (!document.body.textContent?.includes(text)) throw new Error(`Nobody said: ${text}`) },
    close: () => { removeEventListener('hashchange', heard); act(() => root.unmount()); host.remove() },
  }
  opened.push(one)
  await at(...start)
  return one
}
