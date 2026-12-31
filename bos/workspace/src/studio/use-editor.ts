// origin: siso build. Editor state store and React hooks (playback clock, keyboard shortcuts,
// undo/redo stack, snapping, block edits, and saving new cut versions to the clip).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newId, type Clip, type ClipVersion } from '../base/model.ts'
import type { EditFile, EditItem, EditStrength, TakeMedia } from './edit-types.ts'
import { EMPTY_STYLE } from './edit-types.ts'
import {
  applyPatch, buildSnapPoints, clamp, deleteItem, endOf, isLive, moveItem, newItem,
  reorderShot, resolveSnap, shotSlotAt, snapThreshold, splitItem, trimEnd, trimStart,
  type ItemPatch,
} from './edit-ops.ts'
import { playCue } from './audio.ts'
import type { SoundCue } from './chime.ts'

export interface EditorState {
  edit: EditFile
  selected: string | null
  playhead: number
  playing: boolean
  muted: boolean
  snap: boolean
  safeZone: boolean
  zoom: number
  snapAt: number | null
  dirty: boolean
  past: EditFile[]
  future: EditFile[]
  panel: 'block' | 'machine' | 'sounds'
}

export function initialEdit(clip: Clip, latest?: ClipVersion): EditFile {
  const existing = latest?.edit
  if (existing && typeof existing === 'object' && 'items' in existing && Array.isArray((existing as EditFile).items)) {
    return structuredClone(existing as EditFile)
  }
  const shots = clip.shots.length ? clip.shots : [{ id: 's1', order: 1, label: clip.title, frame: 'medium' as const, seconds: 4 }]
  let cursor = 0
  const items: EditItem[] = shots.map((shot, i) => {
    const dur = Math.max(1, shot.seconds ?? 3)
    const item = newItem({
      id: `v-${i + 1}`,
      track: 'video',
      kind: 'clip',
      name: shot.label,
      start: cursor,
      duration: dur,
      source: 'ref',
      reason: '',
      params: { inPt: 0, mediaId: shot.id, angle: shot.frame, vol: 100 },
    })
    cursor += dur
    return item
  })
  const duration = Math.max(4, cursor)
  items.push(
    newItem({
      id: 'cap-1',
      track: 'text',
      kind: 'caption',
      name: clip.title,
      start: 0.2,
      duration: Math.min(3, duration - 0.2),
      source: 'auto',
      reason: '',
      params: { text: clip.script?.split(/[.!?]/)[0]?.trim() || clip.title, size: 100, y: 74 },
    }),
  )
  return {
    file: `${clip.id}.edit.json`,
    version: 1,
    title: clip.title,
    duration,
    ratio: clip.ratio,
    strength: 'more',
    style: structuredClone(EMPTY_STYLE),
    cuts: items.filter((i) => i.kind === 'clip' && i.start > 0).map((i) => i.start),
    items,
  }
}

export function useEditor(clip: Clip, latest: ClipVersion | undefined, meId: string, onSaveVersion: (v: ClipVersion) => void) {
  const [state, setState] = useState<EditorState>(() => ({
    edit: initialEdit(clip, latest),
    selected: null,
    playhead: 0,
    playing: false,
    muted: false,
    snap: true,
    safeZone: false,
    zoom: 1,
    snapAt: null,
    dirty: false,
    past: [],
    future: [],
    panel: 'block',
  }))

  const lastClip = useRef(`${clip.id}:${latest?.id ?? ''}`)
  useEffect(() => {
    const key = `${clip.id}:${latest?.id ?? ''}`
    if (lastClip.current !== key) {
      lastClip.current = key
      setState((prev) => ({ ...prev, edit: initialEdit(clip, latest), selected: null, playhead: 0, playing: false, dirty: false, past: [], future: [] }))
    }
  }, [clip, latest])

  const commit = useCallback((fn: (edit: EditFile) => EditFile) => {
    setState((prev) => {
      const next = fn(prev.edit)
      if (next === prev.edit) return prev
      return { ...prev, edit: next, dirty: true, past: [...prev.past.slice(-49), prev.edit], future: [] }
    })
  }, [])

  const undo = useCallback(() => {
    setState((prev) => {
      if (!prev.past.length) return prev
      const previous = prev.past[prev.past.length - 1]!
      return { ...prev, edit: previous, past: prev.past.slice(0, -1), future: [prev.edit, ...prev.future.slice(0, 49)], dirty: true }
    })
  }, [])

  const redo = useCallback(() => {
    setState((prev) => {
      if (!prev.future.length) return prev
      const next = prev.future[0]!
      return { ...prev, edit: next, past: [...prev.past, prev.edit], future: prev.future.slice(1), dirty: true }
    })
  }, [])

  const setPlayhead = useCallback((t: number) => {
    setState((prev) => ({ ...prev, playhead: clamp(t, 0, prev.edit.duration) }))
  }, [])

  const step = useCallback((by: number) => setState((prev) => ({ ...prev, playing: false, playhead: clamp(prev.playhead + by, 0, prev.edit.duration) })), [])

  const togglePlay = useCallback(() => {
    setState((prev) => {
      const atEnd = prev.playhead >= prev.edit.duration - 0.05
      return { ...prev, playing: !prev.playing, playhead: !prev.playing && atEnd ? 0 : prev.playhead }
    })
  }, [])

  // Playback clock (30fps step via requestAnimationFrame) + triggers audible SFX cues on crossing.
  const playedCues = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!state.playing) { playedCues.current.clear(); return }
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      setState((prev) => {
        if (!prev.playing) return prev
        const next = prev.playhead + dt
        for (const item of prev.edit.items) {
          if (item.kind !== 'sfx' || !isLive(item, prev.edit.strength)) continue
          if (item.start >= prev.playhead && item.start < next && !playedCues.current.has(item.id)) {
            playedCues.current.add(item.id)
            const cue = (typeof item.params.cue === 'string' ? item.params.cue : 'pop') as SoundCue
            const vol = (typeof item.params.vol === 'number' ? item.params.vol : 80) / 100
            playCue(cue, vol, prev.muted)
          }
        }
        if (next >= prev.edit.duration) {
          return { ...prev, playhead: prev.edit.duration, playing: false }
        }
        return { ...prev, playhead: next }
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state.playing])

  const patchItem = useCallback((id: string, patch: ItemPatch) => {
    commit((edit) => ({ ...edit, items: applyPatch(edit.items, { [id]: patch }) }))
  }, [commit])

  const moveWithSnap = useCallback((id: string, start: number, pps: number) => {
    setState((prev) => {
      const x = prev.edit.items.find((i) => i.id === id)
      if (!x) return prev
      if (x.kind === 'clip') {
        const slot = shotSlotAt(prev.edit.items, id, start + x.duration / 2)
        const nextItems = reorderShot(prev.edit.items, id, slot)
        return { ...prev, snapAt: null, edit: { ...prev.edit, items: nextItems }, dirty: true }
      }
      let target = start
      let snapAt: number | null = null
      if (prev.snap) {
        const pts = buildSnapPoints(prev.edit.items, { skip: [id], playhead: prev.playhead, duration: prev.edit.duration, cuts: prev.edit.cuts })
        const hit = resolveSnap([start, start + x.duration], pts, snapThreshold(pps, 10))
        if (hit.at !== null) { target += hit.delta; snapAt = hit.at }
      }
      const nextItems = moveItem(prev.edit.items, id, target, prev.edit.duration)
      return { ...prev, snapAt, edit: { ...prev.edit, items: nextItems }, dirty: true }
    })
  }, [])

  const trimWithSnap = useCallback((id: string, edge: 'start' | 'end', time: number, pps: number) => {
    setState((prev) => {
      let target = time
      let snapAt: number | null = null
      if (prev.snap) {
        const pts = buildSnapPoints(prev.edit.items, { skip: [id], playhead: prev.playhead, duration: prev.edit.duration, cuts: prev.edit.cuts })
        const hit = resolveSnap([time], pts, snapThreshold(pps, 10))
        if (hit.at !== null) { target += hit.delta; snapAt = hit.at }
      }
      const nextItems = edge === 'start'
        ? trimStart(prev.edit.items, id, target)
        : trimEnd(prev.edit.items, id, target, prev.edit.duration)
      return { ...prev, snapAt, edit: { ...prev.edit, items: nextItems }, dirty: true }
    })
  }, [])

  // A drag is one step back, however far it went; a press that moved nothing is none.
  const grab = useCallback(() => setState((prev) => ({ ...prev, past: [...prev.past.slice(-49), prev.edit] })), [])
  const letGo = useCallback(() => setState((prev) => {
    const still = prev.past.at(-1) === prev.edit
    return { ...prev, snapAt: null, past: still ? prev.past.slice(0, -1) : prev.past, future: still ? prev.future : [] }
  }), [])

  const splitSelected = useCallback(() => {
    setState((prev) => {
      const target = prev.selected
        ? prev.edit.items.find((i) => i.id === prev.selected)
        : prev.edit.items.find((i) => i.kind === 'clip' && i.enabled && prev.playhead > i.start + 0.1 && prev.playhead < endOf(i) - 0.1)
      if (!target) return prev
      const res = splitItem(prev.edit.items, target.id, prev.playhead, `b-${newId().slice(0, 6)}`)
      if (!res) return prev
      return { ...prev, selected: res.newId, edit: { ...prev.edit, items: res.items }, dirty: true, past: [...prev.past.slice(-49), prev.edit], future: [] }
    })
  }, [])

  const deleteSelected = useCallback(() => {
    setState((prev) => {
      if (!prev.selected) return prev
      const res = deleteItem(prev.edit.items, prev.selected)
      return { ...prev, selected: null, edit: { ...prev.edit, items: res.items }, dirty: true, past: [...prev.past.slice(-49), prev.edit], future: [] }
    })
  }, [])

  const setStrength = useCallback((strength: EditStrength) => {
    commit((edit) => ({ ...edit, strength }))
  }, [commit])

  const setCaptionPreset = useCallback((captionPreset: string) => {
    commit((edit) => ({ ...edit, style: { ...edit.style, captionPreset } }))
  }, [commit])

  const addSfx = useCallback((cue: SoundCue, label: string) => {
    playCue(cue, 0.7, state.muted)
    commit((edit) => ({
      ...edit,
      items: [
        ...edit.items,
        newItem({
          id: `sfx-${newId().slice(0, 6)}`,
          track: 'audio',
          kind: 'sfx',
          name: label,
          start: clamp(state.playhead, 0, Math.max(0, edit.duration - 0.4)),
          duration: 0.4,
          source: 'you',
          reason: '',
          params: { cue, vol: 85 },
        }),
      ],
    }))
  }, [commit, state.muted, state.playhead])

  /** A take goes behind the last one, and the film grows by it. */
  const addTake = useCallback((take: TakeMedia) => {
    commit((edit) => {
      const start = Math.max(0, ...edit.items.filter((one) => one.kind === 'clip').map(endOf)), duration = Math.max(1, take.durationSec ?? 2.5)
      return { ...edit, duration: Math.max(edit.duration, start + duration), items: [...edit.items, newItem({ id: `v-${newId().slice(0, 6)}`, track: 'video', kind: 'clip', name: take.label, start, duration, source: 'you', reason: '', params: { inPt: 0, mediaId: take.id, angle: take.angle ?? 'medium', vol: 100 } })] }
    })
  }, [commit])

  const saveAsVersion = useCallback((note?: string, poster?: string) => {
    const nextN = Math.max(0, ...clip.versions.map((v) => v.n)) + 1
    const v: ClipVersion = {
      id: `v-${newId().slice(0, 8)}`,
      label: String(nextN),
      n: nextN,
      duration: state.edit.duration,
      edit: structuredClone({ ...state.edit, version: nextN }),
      by: meId,
      at: Date.now(),
      source: 'human',
      ...(poster ? { poster } : {}),
      ...(note ? { note } : {}),
    }
    onSaveVersion(v)
    setState((prev) => ({ ...prev, dirty: false }))
    playCue('uploaded', 0.6, state.muted)
    return v
  }, [clip.versions, meId, onSaveVersion, state.edit, state.muted])

  // Keyboard shortcuts: Space play/pause, S split, arrows one picture (with Shift one second), Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z redo, Backspace/Delete remove.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && target.matches('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === ' ') { e.preventDefault(); togglePlay() }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo() }
      else if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); splitSelected() }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deleteSelected() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deleteSelected, redo, splitSelected, step, togglePlay, undo])

  const selectedItem = useMemo(() => state.edit.items.find((i) => i.id === state.selected) ?? null, [state.edit.items, state.selected])

  return {
    state,
    selectedItem,
    setSelected: useCallback((id: string | null) => setState((prev) => ({ ...prev, selected: id })), []),
    setPanel: useCallback((panel: EditorState['panel']) => setState((prev) => ({ ...prev, panel })), []),
    setPlayhead,
    togglePlay,
    toggleMute: useCallback(() => setState((prev) => ({ ...prev, muted: !prev.muted })), []),
    toggleSnap: useCallback(() => setState((prev) => ({ ...prev, snap: !prev.snap })), []),
    toggleSafeZone: useCallback(() => setState((prev) => ({ ...prev, safeZone: !prev.safeZone })), []),
    setZoom: useCallback((zoom: number) => setState((prev) => ({ ...prev, zoom: clamp(zoom, 0.5, 4) })), []),
    setStrength,
    setCaptionPreset,
    patchItem,
    moveWithSnap,
    trimWithSnap,
    grab,
    letGo,
    splitSelected,
    deleteSelected,
    undo,
    redo,
    addSfx,
    addTake,
    saveAsVersion,
    commit,
  }
}
