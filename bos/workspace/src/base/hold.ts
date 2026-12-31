// Reference-counted guards for work that closing or reloading the page would lose (unsaved edits, running uploads).

let leaveCount = 0
let reloadCount = 0
const reloadListeners = new Set<() => void>()
const waitingReloads = new Set<() => void>()

const preventUnload = (event: BeforeUnloadEvent) => {
  event.preventDefault()
  event.returnValue = ''
}

function syncUnload() {
  if (typeof window === 'undefined') return
  if (leaveCount > 0) window.addEventListener('beforeunload', preventUnload)
  else window.removeEventListener('beforeunload', preventUnload)
}

function notifyReload() {
  for (const listener of [...reloadListeners]) listener()
  if (reloadCount === 0 && waitingReloads.size > 0) {
    for (const run of [...waitingReloads]) {
      waitingReloads.delete(run)
      run()
    }
  }
}

/** Keeps the browser from silently closing or reloading while unsaved work stands on the page. Returns an idempotent release function. */
export function holdLeave(): () => void {
  leaveCount += 1
  syncUnload()
  let released = false
  return () => {
    if (released) return
    released = true
    leaveCount = Math.max(0, leaveCount - 1)
    syncUnload()
  }
}

/** Holds automatic page reloads (and warns on tab close) until long-running work such as uploads finishes. */
export function holdReload(): () => void {
  const releaseLeave = holdLeave()
  reloadCount += 1
  notifyReload()
  let released = false
  return () => {
    if (released) return
    released = true
    reloadCount = Math.max(0, reloadCount - 1)
    releaseLeave()
    notifyReload()
  }
}

export const leaveIsHeld = () => leaveCount > 0
export const reloadIsHeld = () => reloadCount > 0

export function onReloadHoldChange(listener: () => void): () => void {
  reloadListeners.add(listener)
  return () => { reloadListeners.delete(listener) }
}

/** Runs `run` immediately when no reload hold is active, or as soon as all holds release. Returns a cancel function. */
export function whenReloadReady(run: () => void): () => void {
  if (reloadCount === 0) {
    run()
    return () => {}
  }
  waitingReloads.add(run)
  return () => { waitingReloads.delete(run) }
}
