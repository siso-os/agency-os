// origin: siso build. The engine and the store, joined: what is drawn is kept after a short pause and at once when the board is left, what
// others draw comes in as it happens, and pictures go to the source's files and back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CaptureUpdateAction, reconcileElements } from '@excalidraw/excalidraw'
import type { AppState, BinaryFileData, BinaryFiles, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { Box } from '../base/box.ts'
import { newId, type Board } from '../base/model.ts'
import { reach, type Thing } from './shapes.ts'
import { Sync } from './sync.ts'

/** A pause this long and it is kept; somebody who never pauses is kept this often. */
const PAUSE = 350, MOST = 1500
type Elements = Parameters<typeof reconcileElements>[0]
const address = (file: Blob) => new Promise<string>((done, fail) => { const read = new FileReader(); read.onload = () => done(read.result as string); read.onerror = () => fail(read.error); read.readAsDataURL(file) })

/** What is in this person's hand: being moved, sized, drawn or written in, and the words and shapes tied to it. */
export function inHand(state: AppState, things: readonly Thing[]): Set<string> {
  const held = new Set([state.newElement?.id, state.resizingElement?.id, state.editingTextElement?.id, state.multiElement?.id, state.editingLinearElement?.elementId, ...(state.cursorButton === 'down' ? Object.keys(state.selectedElementIds) : [])].filter((id): id is string => !!id))
  if (held.size) for (const one of things) if (one.containerId && (held.has(one.containerId) || held.has(one.id))) held.add(one.id).add(one.containerId)
  return held
}
/** The whole board in sight, clear of the bars; never larger than it was drawn. */
function whole(api: ExcalidrawImperativeAPI) {
  const all = reach(api.getSceneElements() as unknown as Thing[]), { width, height } = api.getAppState()
  if (!all || !width) return
  const small = width < 730, side = small ? 16 : 36, over = small ? 124 : 80, under = 72, zoom = Math.max(.1, Math.min(1, (width - side * 2) / all.width, (height - over - under) / all.height))
  api.updateScene({ appState: { zoom: { value: zoom as never }, scrollX: width / 2 / zoom - all.x - all.width / 2, scrollY: (over + (height - over - under) / 2) / zoom - all.y - all.height / 2 }, captureUpdate: CaptureUpdateAction.NEVER })
}
async function keepPictures(box: Box, id: string, things: readonly Thing[], files: BinaryFiles, sent: Set<string>) {
  for (const one of things) {
    const file = one.fileId && !one.isDeleted ? files[one.fileId] : undefined
    if (!file || sent.has(file.id) || box.one('board', id)?.pictures?.[file.id]) continue
    sent.add(file.id)
    let url: string = file.dataURL
    if (box.source.keepFile) { const kept = newId(); try { await box.source.keepFile(kept, await (await fetch(file.dataURL)).blob()); url = `kept:${kept}` } catch { sent.delete(file.id); continue } }
    const board = box.one('board', id)
    if (board) box.quietly(() => box.patch('board', id, { pictures: { ...board.pictures, [file.id]: { type: file.mimeType, url, at: Date.now() } } }))
  }
}
async function bringPictures(box: Box, pictures: Board['pictures'], api: ExcalidrawImperativeAPI, asked: Set<string>) {
  const missing = Object.entries(pictures ?? {}).filter(([id]) => !asked.has(id) && !api.getFiles()[id])
  await Promise.all(missing.map(async ([id, { type, url, at }]) => {
    asked.add(id)
    const file = url.startsWith('kept:') ? await box.source.openFile?.(url.slice(5)) : null, dataURL = file ? await address(file) : url.startsWith('kept:') ? '' : url
    if (dataURL) api.addFiles([{ id, mimeType: type, dataURL, created: at } as BinaryFileData]); else asked.delete(id)
  }))
}

export function useDraw(box: Box, id: string, off: boolean) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null), last = useRef<{ things: readonly Thing[]; files: BinaryFiles }>({ things: [], files: {} }), heard = useRef<(() => void) | null>(null), placed = useRef(false)
  useEffect(() => {
    if (!api) return
    let timer: ReturnType<typeof setTimeout> | undefined, since = 0, seen = 0, gone = false, sync: Sync | null = null
    const sent = new Set<string>(), asked = new Set<string>()
    // The engine empties its scene before this page hears that it is left, so what it last said is used from then on.
    const things = () => (gone ? last.current.things : (api.getSceneElementsIncludingDeleted() as unknown as readonly Thing[]))
    const keep = () => { clearTimeout(timer); timer = undefined; since = 0; if (off || !sync) return; sync.keep(); void keepPictures(box, id, things(), last.current.files, sent) }
    const later = () => { const now = Date.now(); since ||= now; clearTimeout(timer); timer = setTimeout(keep, Math.max(0, Math.min(PAUSE, since + MOST - now))) }
    const take = () => { if (!sync) return; if (sync.take()) later(); void bringPictures(box, box.one('board', id)?.pictures, api, asked) }
    heard.current = () => {
      // The first word from the engine is that the board stands: only then is there something to compare.
      if (!sync) { sync = new Sync(box, id, { things, held: () => inHand(api.getAppState(), things()), mix: (here, came) => reconcileElements(here as unknown as Elements, came as never, api.getAppState()) as unknown as Thing[], show: (next) => api.updateScene({ elements: next as never, captureUpdate: CaptureUpdateAction.NEVER }) }); take(); if (!placed.current) { placed.current = true; whole(api) } }
      if (sync.waits) take()
      const now = last.current.things.reduce((sum, one) => (Math.imul(sum, 31) + one.versionNonce) | 0, last.current.things.length)
      if (now !== seen) { seen = now; later() }
    }
    const stop = box.subscribe(take), hide = () => { if (document.visibilityState === 'hidden' && timer) keep() }
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', keep)
    return () => { gone = true; stop(); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', keep); if (timer) keep(); heard.current = null }
  }, [api, box, id, off])
  const onChange = useCallback((things: Elements, _state: AppState, files: BinaryFiles) => { last.current = { things: things as unknown as readonly Thing[], files }; heard.current?.() }, [])
  return useMemo(() => ({ api, setApi, onChange }), [api, onChange])
}
