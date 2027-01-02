// origin: siso build. The pages that extensions declared (`@agency-os/sdk`), in the menu like any other. The server draws one and this shows it in a closed
// frame: no script, no form and no way out of it, so a page cannot act for whoever looks at it.
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import type { PageEntry } from '../../packages/sdk/index.ts'
import { modulesFor } from '../all.tsx'
import { useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { words } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import type { WorkspaceProps } from '../os.tsx'
import { OWN } from './find.ts'
import { usePage } from './use-page.ts'

const useT = words({ coming: 'Loading…', failed: 'This page did not open.', again: 'Try again' }, { coming: 'Đang tải…', failed: 'Không mở được trang này.', again: 'Thử lại' })
function frameOf({ extension, id, label }: PageEntry) {
  return function ExtensionFrame() {
    const t = useT(), { lang } = useHouse(), [said, again] = usePage(extension, id)
    if (said === null) return <p role="status">{t.coming}</p>
    if (said === 'failed') return <StateNotice kind="offline" title={t.failed} action={<Button onClick={again}>{t.again}</Button>} />
    return <iframe title={lang === 'vi' ? label.vi ?? label.en : label.en} sandbox="" srcDoc={said.html} style={{ border: 0, width: '100%', height: '100%', minHeight: '70vh' }} />
  }
}
export function withPages(more: Omit<WorkspaceProps, 'box'>, pages: readonly PageEntry[]): Omit<WorkspaceProps, 'box'> {
  const drawn = pages.map((one) => ({ one, page: frameOf(one) })), before = more.modules ?? modulesFor
  return {
    ...more,
    modules: (lang) => [...before(lang), ...drawn.map(({ one, page }): Module => ({ id: one.key, label: lang === 'vi' ? one.label.vi ?? one.label.en : one.label.en, icon: <Glyph icon={one.icon} or="Layers" />, page }))],
    own: new Set([...(more.own ?? OWN), ...pages.map((one) => one.key)]),
  }
}
