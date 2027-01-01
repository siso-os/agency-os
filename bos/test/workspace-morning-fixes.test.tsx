// @vitest-environment jsdom
// Guards found in the Vietnamese first-morning walk:
// 1. Every `#/settings/<section>` tool link in tools-index.ts matches a real section id in settings.tsx.
// 2. A film that is not there (404) gives the Vietnamese fallback in the HelpDrawer instead of a dead box.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import HelpDrawer from '../workspace/src/learn/help-drawer.tsx'
import { closeLearn, openLearn } from '../workspace/src/learn/state.ts'
import { TOOLS } from '../workspace/src/tools-index.ts'

describe('first-morning walk fixes', () => {
  it('points every #/settings/* search tool to an existing settings section id', () => {
    const src = readFileSync(resolve(__dirname, '../workspace/src/settings/settings.tsx'), 'utf8')
    const block = /const SECTIONS = \[([\s\S]*?)\] as const/.exec(src)?.[1] ?? ''
    const sections = new Set([...block.matchAll(/\['([^']+)'/g)].map((m) => m[1]!))
    expect(sections.has('here')).toBe(true)
    expect(sections.has('places')).toBe(true)
    for (const tool of TOOLS) {
      if (tool.href.startsWith('#/settings/')) {
        const id = tool.href.slice('#/settings/'.length).split('/')[0]!
        expect(sections.has(id), `${tool.id} points to missing settings section "${id}"`).toBe(true)
      }
    }
  })

  it('switches HelpDrawer film to Vietnamese fallback text when <video> fails to load', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
    HTMLDialogElement.prototype.close ??= function () { this.open = false }
    setLocale('vi')
    const box = new Box(memorySource(), bare({ name: 'Demo', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner', name: 'Owner' }))
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        openLearn('page')
        root.render(<BoxContext value={box}><HelpDrawer pageId="home" pageLabel="Trang chủ" /></BoxContext>)
      })
      const video = document.body.querySelector('.ln-film video') as HTMLVideoElement | null
      expect(video).not.toBeNull()
      const film = video!.querySelector('source')
      expect(film?.getAttribute('src')).toBe('/help-video/dang-nhap.mp4')
      // A file that is not there is told to the source, not to the video around it, and that error does not rise.
      await act(async () => {
        film!.dispatchEvent(new Event('error'))
      })
      expect(document.body.querySelector('.ln-film video')).toBeNull()
      expect(document.body.querySelector('.ln-film-fallback')?.textContent).toContain('chưa gắn tệp video hướng dẫn')
    } finally {
      await act(async () => { closeLearn(); root.unmount() })
      host.remove()
    }
  })
})
