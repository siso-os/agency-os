// origin: siso build. Tiny shared open state for the single "Cách làm việc này" drawer and real-use receipt writer.
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import type { Box } from '../base/box.ts'
import { go } from '../base/words.ts'

export type LearnTab = 'page' | 'owner'

interface LearnState {
  open: boolean
  tab: LearnTab
}

let state: LearnState = { open: false, tab: 'page' }
const listeners = new Set<() => void>()
const emit = () => { for (const fn of listeners) fn() }

let notesHost: HTMLElement | null = null
const notesListeners = new Set<() => void>()
const emitNotes = () => { for (const fn of notesListeners) fn() }

/** True when an ancestor (Workspace) already mounts the shared LearnDrawer. */
export const LearnHostContext = createContext(false)
export const useLearnHost = () => useContext(LearnHostContext)

export function setLearnNotesHost(el: HTMLElement | null): void {
  if (notesHost === el) return
  notesHost = el
  emitNotes()
}

export function useLearnNotesHost(): HTMLElement | null {
  return useSyncExternalStore(
    (fn) => { notesListeners.add(fn); return () => { notesListeners.delete(fn) } },
    () => notesHost,
    () => null,
  )
}

export function openLearn(tab: LearnTab = 'page'): void {
  state = { open: true, tab }
  emit()
}

export function setLearnTab(tab: LearnTab): void {
  if (state.tab === tab) return
  state = { ...state, tab }
  emit()
}

export function closeLearn(): void {
  if (!state.open) return
  state = { ...state, open: false }
  emit()
}

export function useLearnState(): LearnState {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    () => state,
    () => state,
  )
}

function recordKey(box: Box, key: string, now = Date.now()): void {
  if (box.demo) return
  const me = box.one('person', box.me)
  if (!me || me.agent || me.access === 'guest') return
  if (me.learn?.[key]) return
  box.quietly(() => {
    box.patch('person', me.id, { learn: { ...(me.learn ?? {}), [key]: now } })
  })
}

/** Records a real visit to a page or sub-route once on the person, so tasks and owner lessons tick from real use. */
export function recordLearnVisit(box: Box, path: readonly string[], now = Date.now()): void {
  const [page, sub] = path
  if (!page || page === 'door' || page === 'begin') return
  recordKey(box, `page:${page}`, now)
  if (page === 'agents' && sub === 'may') recordKey(box, 'act:agent_may', now)
}

export function recordLearnAct(box: Box, act: 'undo' | 'agent_off' | 'agent_may', now = Date.now()): void {
  recordKey(box, `act:${act}`, now)
}

/** The Training address is folded into this drawer, unless the app carries a training page of its own in `own/training`. */
export const trainingFolded = (at: string, own: ReadonlySet<string>): boolean => at === 'training' && !own.has('training')

export function useTrainingRedirect(folded: boolean, owner: boolean): void {
  useEffect(() => {
    if (!folded) return
    const tab: LearnTab = owner ? 'owner' : 'page'
    const id = setTimeout(() => { go('home'); openLearn(tab) }, 0)
    return () => clearTimeout(id)
  }, [folded, owner])
}
