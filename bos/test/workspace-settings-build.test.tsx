// @vitest-environment jsdom
// Settings say which version runs, in the words of the server that runs it, or that it cannot be known.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Ground } from '../workspace/src/base/model.ts'
import Foundation from '../workspace/src/settings/foundation.tsx'

let host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setLocale('en'); vi.unstubAllGlobals() })
async function says(build: Ground['build'], lang: 'en' | 'vi' = 'en', ground?: () => Promise<Ground>) {
  setLocale(lang)
  const source = { ...memorySource(), ground: ground ?? (async () => ({ log: { ok: true, many: 0, head: '' }, tried: null, tries: false, build })) }
  await act(async () => root.render(<BoxContext value={new Box(source, bare({ lang }))}><Foundation /></BoxContext>))
  return host.querySelector('[data-verify=build]')
}
const whole = { commit: '0123456789ab', kit: 'abcdef0123456789', changed: false, partial: false }

it('names the kit and the code in both languages', async () => {
  expect((await says(whole))?.textContent).toBe('Version running now Kit abcdef0123456789 · code 0123456789ab')
  expect((await says(whole, 'vi'))?.textContent).toBe('Phiên bản đang chạy Bộ ứng dụng abcdef0123456789 · mã nguồn 0123456789ab')
})
it('says that files had changed, and that an update stopped halfway', async () => {
  expect((await says({ ...whole, changed: true }))?.textContent).toContain('with changes not saved in Git')
  const half = await says({ ...whole, kit: null, partial: true })
  expect(half?.textContent).toContain('An update stopped halfway'); expect(half?.getAttribute('role')).toBe('alert'); expect(half?.textContent).not.toContain('Kit')
})
it('makes nothing up: a server that does not say, an older one, and one that does not answer', async () => {
  expect((await says(null))?.textContent).toContain('does not say which version it runs')
  expect((await says(undefined))?.textContent).toContain('does not say which version it runs')
  expect(await says(null, 'en', async () => { throw new Error('403') })).toBeNull()
})
