// origin: siso build. Per-person active department preference, stored locally with live React subscription.
import { useSyncExternalStore } from 'react'
import { deptPrefKey } from './engine.ts'

const listeners = new Set<() => void>()
const emit = () => { for (const fn of listeners) fn() }

export function readDeptPref(houseName: string, personId: string): string {
  try { return localStorage.getItem(deptPrefKey(houseName, personId)) ?? '' } catch { return '' }
}

export function writeDeptPref(houseName: string, personId: string, deptId: string): void {
  try {
    const key = deptPrefKey(houseName, personId)
    if (deptId) localStorage.setItem(key, deptId)
    else localStorage.removeItem(key)
  } catch { /* storage unavailable */ }
  emit()
  try { window.dispatchEvent(new CustomEvent('ws-dept-pref')) } catch { /* non-browser */ }
}

export function useDeptPref(houseName: string, personId: string): [string, (deptId: string) => void] {
  const value = useSyncExternalStore(
    (onStoreChange) => { listeners.add(onStoreChange); return () => { listeners.delete(onStoreChange) } },
    () => readDeptPref(houseName, personId),
    () => '',
  )
  return [value, (deptId: string) => writeDeptPref(houseName, personId, deptId)]
}
