// origin: own build. The board of the first page: what somebody chose for this kind of screen, else what the owner laid for everybody, else
// as it comes. Each kind of screen has its own order, for a phone is read from the top; what is put away on one is away on the other too,
// until that one is arranged. Kept with the person, so it is the same on the next device they sign in on.
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { usePersonal, type HomeBoardChoice } from '../yours/index.ts'
import {
  clearHomeBoardLayout,
  fromChoice,
  isDefaultHomeBoardLayout,
  loadHomeBoardLayout,
  resetHomeBoardLayout,
  resolveHomeBoardLayout,
  toChoice,
  withoutAway,
  type HomeBoardContext,
  type HomeBoardLayout,
  type HomeBoardScope,
} from './engine.ts'
import { arrangement, handBoard, useArranging } from './store.ts'
import './arrange.css'

/** `short`: the page is the phone's own, which begins with the day. */
export function useHomeBoard(scope: HomeBoardScope, activeContext: HomeBoardContext, short = false) {
  const { active, me, screen, safe, change, reset, share } = usePersonal(), on = useArranging()
  const key = `home.board.${screen}` as const, other = screen === 'phone' ? 'home.board.desk' : 'home.board.phone'
  const chosen: HomeBoardChoice | undefined = active[key]?.value
  const beside: HomeBoardChoice | undefined = me.personal?.[key] || (chosen && !me.personal?.[other]) ? undefined : active[other]?.value
  // What an earlier version kept in this one browser counts until something is chosen here.
  const layout = useMemo(() => {
    const kept = chosen ? resolveHomeBoardLayout(fromChoice(chosen), activeContext) : safe || beside ? null : loadHomeBoardLayout(scope, activeContext)
    const base = kept && (chosen || !isDefaultHomeBoardLayout(kept, activeContext)) ? kept : resetHomeBoardLayout(activeContext, short)
    return beside ? withoutAway(base, beside) : base
  }, [safe, chosen, beside, scope, activeContext, short])

  const apply = useCallback((next: HomeBoardLayout) => {
    change(key, toChoice(resolveHomeBoardLayout(next, activeContext)))
    clearHomeBoardLayout(scope)
  }, [change, key, scope, activeContext])
  const onReset = useCallback(() => { clearHomeBoardLayout(scope); reset(key, other) }, [reset, key, other, scope])

  // Handed on once for each arrangement, not each time the page is drawn; what it does is always the newest.
  const does = useRef({ apply, reset: onReset, share: () => {} }), mine = !!me.personal?.[key], owner = me.access === 'owner'
  does.current = { apply, reset: onReset, share: () => { share(key) } }
  const board = useMemo(() => ({ layout, mine, apply: (next: HomeBoardLayout) => { does.current.apply(next) }, reset: () => { does.current.reset() }, ...(owner && mine ? { share: () => { does.current.share() } } : {}) }), [layout, mine, owner])
  const last = useRef(board); last.current = board
  // Only a board that lies on the page: a business with nothing in it yet is asked what it is, and has no cards to lay. That can change with
  // any drawing of the page, so it is looked at after each; the same board handed on again tells nobody anything.
  useEffect(() => { handBoard(document.querySelector('[data-home-board]') ? board : null) })
  useEffect(() => () => { if (arrangement().board === last.current) handBoard(null) }, [])

  // While somebody arranges, everything is drawn, so what is put away can be shown in the tray as it is; arrange.css takes it off the page.
  const drawn = useMemo<HomeBoardLayout>(() => (on ? { version: 1, widgets: layout.widgets.map((one) => (one.hidden ? { ...one, hidden: false } : one)) } : layout), [on, layout])
  return { layout: drawn }
}
