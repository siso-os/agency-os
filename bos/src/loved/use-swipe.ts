// origin: siso build. A row under a finger: pushed one way it goes on, pushed the other way it opens what else can be done with it,
// held still it is chosen. One set of listeners serves the whole list, up and down stay the page's own, and a row that has nowhere to
// go gives a little and comes back. The page draws what lies under the row; here it only learns how far it was pushed:
//   data-push="on|more"  which way   data-far  far enough to count   data-deep  twice as far   --by  how far, in px
export interface Pushes {
  /** Whether a row goes that way at all. */
  can: (id: string, way: 'on' | 'more') => boolean
  /** It has begun to move, and what lies under it is wanted; nothing: it is home again. */
  onPush?: (id: string | null) => void
  /** `deep`: pushed twice as far, for whoever wants the last step at once. */
  onGo: (id: string, way: 'on' | 'more', deep: boolean) => void
  onHold?: (id: string) => void
}
const FAR = 84, DEEP = 210, STILL = 10, HELD = 420, HOME = 260
/** For the list, as its ref; its rows say who they are with `data-row`. `now` is asked each time, so it never holds what is old. */
export function pushedRows(now: () => Pushes) {
  return (list: HTMLElement | null) => {
    if (!list) return
    let at: { x: number; y: number; time: number; row: HTMLElement; id: string } | null = null, by = 0, way: 'on' | 'more' | null = null, quiet = false, wait: ReturnType<typeof setTimeout> | undefined
    const buzz = (ms: number) => navigator.vibrate?.(ms)
    const home = (row: HTMLElement) => {
      row.style.removeProperty('--by'); delete row.dataset.far; delete row.dataset.deep; row.dataset.home = ''
      setTimeout(() => { if (row.dataset.home === undefined) return; delete row.dataset.home; delete row.dataset.push; now().onPush?.(null) }, HOME)
    }
    const start = (event: TouchEvent) => {
      clearTimeout(wait); quiet = false
      const [one, two] = event.touches, row = (event.target as Element).closest<HTMLElement>('[data-row]')
      // From the very edge a phone goes back.
      if (!one || two || !row || one.clientX < 18 || (event.target as Element).closest('input, select, textarea')) { if (at && way) home(at.row); at = null; way = null; return }
      at = { x: one.clientX, y: one.clientY, time: event.timeStamp, row, id: row.dataset.row! }; way = null; by = 0
      wait = setTimeout(() => { if (!at || way) return; const { id } = at; at = null; if (!now().onHold) return; quiet = true; buzz(12); now().onHold!(id) }, HELD)
    }
    const move = (event: TouchEvent) => {
      const one = event.touches[0]; if (!at || !one) return
      const x = one.clientX - at.x, y = one.clientY - at.y
      if (!way) {
        if (Math.hypot(x, y) < STILL) return
        clearTimeout(wait)
        if (Math.abs(y) > Math.abs(x) * .8) { at = null; return }
        way = x > 0 ? 'on' : 'more'; at.row.dataset.push = way; delete at.row.dataset.home; now().onPush?.(at.id)
      }
      event.preventDefault()
      const can = now().can(at.id, way), far = way === 'on' ? Math.max(0, x) : Math.max(0, -x), go = can ? Math.min(far, FAR) + Math.max(0, far - FAR) * .45 : Math.min(26, far * .22), is = can && far >= FAR
      by = way === 'on' ? go : -go
      if (is !== (at.row.dataset.far !== undefined)) { if (is) { at.row.dataset.far = ''; buzz(8) } else delete at.row.dataset.far }
      if ((is && far >= DEEP) !== (at.row.dataset.deep !== undefined)) { if (is && far >= DEEP) { at.row.dataset.deep = ''; buzz(14) } else delete at.row.dataset.deep }
      at.row.style.setProperty('--by', `${by}px`)
    }
    const end = (event: TouchEvent) => {
      clearTimeout(wait)
      if (!at || !way) { at = null; return }
      const { row, id, time } = at, far = row.dataset.far !== undefined || (event.type === 'touchend' && Math.abs(by) > 34 && Math.abs(by) / Math.max(1, event.timeStamp - time) > .55 && now().can(id, way)), gone = way
      const deep = row.dataset.deep !== undefined
      quiet = true; at = null; way = null; home(row)
      if (far && event.type === 'touchend') now().onGo(id, gone, deep)
    }
    // The click a finger leaves behind is not one after it pushed or held.
    const click = (event: Event) => { if (!quiet) return; quiet = false; event.preventDefault(); event.stopPropagation() }
    const menu = (event: Event) => { if (at || quiet) event.preventDefault() }
    list.addEventListener('touchstart', start, { passive: true }); list.addEventListener('touchmove', move, { passive: false }); list.addEventListener('touchend', end); list.addEventListener('touchcancel', end); list.addEventListener('click', click, true); list.addEventListener('contextmenu', menu)
    return () => { clearTimeout(wait); list.removeEventListener('touchstart', start); list.removeEventListener('touchmove', move); list.removeEventListener('touchend', end); list.removeEventListener('touchcancel', end); list.removeEventListener('click', click, true); list.removeEventListener('contextmenu', menu) }
  }
}
