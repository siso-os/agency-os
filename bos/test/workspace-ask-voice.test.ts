// @vitest-environment jsdom
// Speaking, as a setting: an owner switches it off for the whole business in one place, everybody's own switch says so, and nothing here listens any more.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SpeakNote, MicButton } from '../workspace/src/ask/speak.tsx'
import { useHearing } from '../workspace/src/ask/use-hearing.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Source } from '../workspace/src/base/model.ts'
import { SettingsPage } from '../workspace/src/settings/settings.tsx'
import { useHear } from '../workspace/src/ways/use-hear.ts'

let host: HTMLElement, root: ReturnType<typeof createRoot>
const begun = vi.fn()
class Fake { onend: (() => void) | null = null; onstart: (() => void) | null = null; start() { begun(); this.onstart?.() } stop() { this.onend?.() } abort() { this.onend?.() } }
beforeEach(() => {
  begun.mockReset(); localStorage.clear(); vi.stubGlobal('SpeechRecognition', Fake)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }))
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(async () => { await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals() })

const shop = ({ lang = 'en', staff, home }: { lang?: 'en' | 'vi'; staff?: boolean; home?: boolean } = {}) => {
  setLocale(lang); const held = bare({ lang }, { id: 'ann', name: 'Ann' }); held.house![0]!.name = 'Pine Shop'
  if (staff) { held.person!.push({ id: 'bob', name: 'Bob', access: 'edit', role: 'Staff', team: 'Ops' } as never); held.house![0]!.me = 'bob' }
  const box = new Box(Object.assign(memorySource(), home ? { live: { between: { iceConfig: async () => ({ ice: [], policy: { zeroEgress: true } }) } } } : {}) as Source, held); if (staff) box.me = 'bob'
  return box
}
const show = (box: Box, what: ReactNode) => act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, what))) })
const settings = (box: Box) => show(box, h(SettingsPage, { path: ['house'], modules: [] }))
const row = (words: string) => [...host.querySelectorAll('.ws-set-row')].find((one) => one.querySelector('span > span')?.firstChild?.textContent === words) as HTMLElement
const switchOf = (words: string) => row(words).querySelector('input[role="switch"]') as HTMLInputElement
const press = (one: HTMLElement) => act(async () => { one.click() })
function Mic() { const { ear, into } = useHearing('en', () => undefined); return h('div', null, h(SpeakNote, { ear, name: 'Pine Shop' }), h(MicButton, { ear, into, onDrop: () => undefined })) }
const mic = () => host.querySelector('.ask-mic') as HTMLButtonElement

describe('an owner switches voice off for the whole business', () => {
  it('in one place, and everybody\'s own switch says who did and cannot be moved', async () => {
    const box = shop(); await settings(box); expect(switchOf('Voice').checked).toBe(true); expect(switchOf('Your voice, on this device').disabled).toBe(false)
    await press(switchOf('Your voice, on this device')); expect(switchOf('Your voice, on this device').checked).toBe(true)
    await press(switchOf('Voice')); expect(box.one('house', 'house')!.hears).toBe(false)
    const mine = switchOf('Your voice, on this device'); expect([mine.checked, mine.disabled]).toEqual([false, true]); expect(row('Your voice, on this device').textContent).toContain('Pine Shop has switched voice off for everybody.')
    // On again: what each of them had chosen is as it was.
    await press(switchOf('Voice')); expect(box.one('house', 'house')!.hears).toBeUndefined(); expect(switchOf('Your voice, on this device').checked).toBe(true)
  })
  it('and it can be taken back like any other change', async () => { const box = shop(); await settings(box); await press(switchOf('Voice')); await act(async () => { box.undo() }); expect(box.one('house', 'house')!.hears).toBeUndefined() })
  it('somebody who is not an owner sees it and cannot move it, and still has their own', async () => {
    const box = shop({ staff: true }); Object.assign(box.source, { keys: {} }); await settings(box)
    expect(switchOf('Voice').matches(':disabled')).toBe(true); expect(switchOf('Your voice, on this device').matches(':disabled')).toBe(false)
  })
  it('in Vietnamese too', async () => { const box = shop({ lang: 'vi' }); await settings(box); await press(switchOf('Giọng nói')); expect(row('Giọng nói của bạn, trên thiết bị này').textContent).toContain('Pine Shop đã tắt giọng nói cho tất cả mọi người.') })
})
describe('switched off, nothing listens', () => {
  it('the microphone in Ask stays, and one press says why', async () => {
    const box = shop(); localStorage.clear(); await show(box, h(Mic)); await act(async () => { box.patch('house', 'house', { hears: false }) })
    await press(mic()); expect(begun).not.toHaveBeenCalled(); expect(host.querySelector('.ask-why')?.textContent).toContain('Pine Shop has switched voice off.')
  })
  it('it stops at once while somebody speaks', async () => {
    // Somebody who has not said yes yet: a yes is remembered for each person.
    const box = shop({ staff: true }); await show(box, h(Mic)); await press(mic()); await press([...host.querySelectorAll('button')].find((one) => one.textContent === 'Turn on')!); await press(mic()); expect(begun).toHaveBeenCalledTimes(1); expect(mic().dataset.on).toBe('true')
    await act(async () => { box.patch('house', 'house', { hears: false }) }); expect(mic().dataset.on).toBeUndefined()
  })
  it('nor do the other pages that can be spoken to', async () => {
    const box = shop(); let ear: ReturnType<typeof useHear> | undefined; const Other = () => { ear = useHear('en', { onWords: () => undefined, onDone: () => undefined }); return null }
    await show(box, h(Other)); expect(ear!.can).toBe(true); await act(async () => { box.patch('house', 'house', { hears: false }) }); expect(ear!.can).toBe(false); await act(async () => { ear!.listen() }); expect(begun).not.toHaveBeenCalled()
  })
})
describe('what else decides says so on your own switch', () => {
  it('a browser that cannot hear', async () => { vi.stubGlobal('SpeechRecognition', undefined); const box = shop(); await settings(box); expect(switchOf('Your voice, on this device').disabled).toBe(true); expect(row('Your voice, on this device').textContent).toMatch(/cannot turn speech into words|secure address/) })
  it('a business that lets nothing out', async () => { const box = shop({ home: true }); await settings(box); expect(switchOf('Your voice, on this device').disabled).toBe(true); expect(row('Your voice, on this device').textContent).toContain('Nothing leaves this business') })
})
