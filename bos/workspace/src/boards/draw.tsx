// origin: siso build. The drawing itself. Excalidraw (MIT) is the engine, taken from npm so its fixes keep coming; what it may do here is
// this file, how it looks is draw.css, and how it is kept is use-draw.ts.
import { useCallback, useState, type KeyboardEvent } from 'react'
import { Excalidraw, MainMenu } from '@excalidraw/excalidraw'
import { LayoutGrid } from 'lucide-react'
import { usePageMode } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { letters } from './fonts.ts'
import { inOrder } from './shapes.ts'
import { useDraw } from './use-draw.ts'
import './draw.css'

letters()
const useT = words({ grid: 'Grid', board: 'Whiteboard', menu: 'Board menu' }, { grid: 'Lưới', board: 'Bảng trắng', menu: 'Menu của bảng' })
export default function Draw({ id, off }: { id: string; off: boolean }) {
  const box = useBox(), t = useT(), mode = usePageMode(), { lang } = useHouse(), { api, setApi, onChange } = useDraw(box, id, off)
  const [first] = useState(() => ({
    elements: structuredClone(inOrder(box.one('board', id)?.drawn ?? {})) as never,
    // Clean lines, and letters that have every Vietnamese mark. A hand-drawn line is one press away.
    appState: { currentItemFontFamily: 6, currentItemRoughness: 0, currentItemStrokeWidth: 2 as const, currentItemFillStyle: 'solid' as const, showWelcomeScreen: false },
  }))
  // The help has nothing in it to stand on, so its way out is ours.
  // The engine leaves its menu button without a name, and draws it anew when the screen gets narrow.
  const named = useCallback((within: HTMLDivElement | null) => {
    if (!within) return
    const name = () => { for (const one of within.querySelectorAll('.main-menu-trigger')) if (one.getAttribute('aria-label') !== t.menu) one.setAttribute('aria-label', t.menu) }
    const seen = new MutationObserver(name); name(); seen.observe(within, { childList: true, subtree: true })
    return () => seen.disconnect()
  }, [t.menu])
  // Undo here is the board's own, and a key that did something on the board does nothing to the page around it. 0 is the eraser, as it says on the bar; the engine would open its library too.
  const before = (event: KeyboardEvent) => { if (event.key === 'Escape' && api?.getAppState().openDialog?.name === 'help') { api.updateScene({ appState: { openDialog: null } }); event.stopPropagation(); return } if (event.key === '0' && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(event.target.tagName))) { event.stopPropagation(); if (!off) api?.setActiveTool({ type: 'eraser' }) } }
  const after = (event: KeyboardEvent) => { if (event.isDefaultPrevented() || ((event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key))) event.stopPropagation() }
  return (
    <div className="ws-draw" ref={named} onKeyDownCapture={before} onKeyDown={after}>
      <Excalidraw excalidrawAPI={setApi} initialData={first} onChange={onChange} langCode={lang === 'vi' ? 'vi-VN' : 'en'} theme={mode} viewModeEnabled={off} name={box.one('board', id)?.title || t.board} autoFocus={!off} aiEnabled={false} validateEmbeddable={false}
        UIOptions={{ canvasActions: { changeViewBackgroundColor: false, clearCanvas: false, export: false, loadScene: false, saveToActiveFile: false, toggleTheme: false, saveAsImage: true } }}
        onLinkOpen={(element, event) => { const at = element.link?.indexOf('#/') === 0 ? element.link : element.link?.startsWith(`${location.origin}${location.pathname}#/`) ? element.link.slice(element.link.indexOf('#/')) : ''; if (at) { event.preventDefault(); location.hash = at } }}>
        <MainMenu>
          <MainMenu.DefaultItems.SaveAsImage /><MainMenu.DefaultItems.SearchMenu />
          <MainMenu.Item icon={<LayoutGrid strokeWidth={1.5} />} shortcut="Ctrl+'" onSelect={() => api?.updateScene({ appState: { gridModeEnabled: !api.getAppState().gridModeEnabled } })}>{t.grid}</MainMenu.Item>
          <MainMenu.DefaultItems.Help />
        </MainMenu>
      </Excalidraw>
    </div>
  )
}
