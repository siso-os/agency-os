// origin: siso build. Pure engine for stepped show goals (up to 5 steps, stop vs repeat), tip-rush warmth (0..3),
// and signed, revocable public OBS overlay payloads with zero private fields.
import type { Show, ShowGoalStep, ShowOverlay } from '../base/model.ts'
import { activeBreak, currentGoalProgress, startedAtOf } from './shows.ts'

export const MAX_GOAL_STEPS = 5
export const WARM_MS = 60_000

export interface GoalPlanStep extends ShowGoalStep {
  index: number
  start: number
  end: number
  fill: number
  done: boolean
  active: boolean
}

export interface GoalPlan {
  steps: GoalPlanStep[]
  currentStepIndex: number
  activeStep: GoalPlanStep | null
  current: number
  target: number
  overallShare: number
  reached: boolean
  mode: 'stop' | 'repeat'
  laps: number
}

/** Resolve up to 5 sequential goal steps (falling back to single target when steps are omitted). */
export function goalPlanOf(show: Show, rawCurrent?: number | null): GoalPlan {
  const progress = currentGoalProgress(show)
  const current = Math.max(0, rawCurrent !== undefined && rawCurrent !== null ? rawCurrent : (progress.current ?? 0))
  const mode = show.goal?.mode ?? 'stop'
  const rawSteps: ShowGoalStep[] = show.goal?.steps?.length
    ? show.goal.steps.slice(0, MAX_GOAL_STEPS)
    : show.goal
      ? [{ id: 'g-1', label: show.goal.label, target: Math.max(1, show.goal.target), then: '' }]
      : []

  if (!rawSteps.length) {
    return { steps: [], currentStepIndex: -1, activeStep: null, current, target: 0, overallShare: 0, reached: false, mode, laps: 0 }
  }

  const totalTarget = Math.max(1, rawSteps.at(-1)!.target)
  const laps = mode === 'repeat' && current >= totalTarget ? Math.floor(current / totalTarget) : 0
  const effective = mode === 'repeat' && current >= totalTarget ? current % totalTarget : current

  const steps: GoalPlanStep[] = rawSteps.map((step, i) => {
    const start = i === 0 ? 0 : rawSteps[i - 1]!.target
    const end = Math.max(start + 1, step.target)
    const span = Math.max(1, end - start)
    const fill = effective >= end ? 1 : effective <= start ? 0 : (effective - start) / span
    return { ...step, index: i, start, end, fill, done: effective >= end, active: false }
  })

  let activeIdx = steps.findIndex((one) => !one.done)
  if (activeIdx < 0) activeIdx = steps.length - 1
  if (steps[activeIdx]) steps[activeIdx]!.active = true

  return {
    steps,
    currentStepIndex: activeIdx,
    activeStep: steps[activeIdx] ?? null,
    current,
    target: totalTarget,
    overallShare: Math.min(999, Math.round((current / totalTarget) * 100)),
    reached: current >= totalTarget,
    mode,
    laps,
  }
}

/** Warmth level 0..3 based on how many gifts/events arrived within the last 60 seconds. Cools silently. */
export function warmthOf(eventTimes: readonly number[], now: number): 0 | 1 | 2 | 3 {
  let count = 0
  for (const at of eventTimes) {
    if (at <= now && now - at <= WARM_MS) count += 1
  }
  if (count >= 8) return 3
  if (count >= 5) return 2
  if (count >= 3) return 1
  return 0
}

/** Lightweight deterministic token signature (pure JS, works in browser and server without Node crypto). */
export function signOverlayToken(showId: string, rev: number, salt: string): string {
  const input = `${showId}:${rev}:${salt}`
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i)
    h1 ^= c
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= c + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  const partA = (h1 >>> 0).toString(36).padStart(7, '0')
  const partB = (h2 >>> 0).toString(36).padStart(7, '0')
  return `r${rev}-${partA}${partB}`
}

export function createOverlayConfig(show: Show, now = Date.now(), prev?: ShowOverlay): ShowOverlay {
  const rev = (prev?.rev ?? 0) + 1
  const salt = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  return {
    token: signOverlayToken(show.id, rev, salt),
    createdAt: now,
    rev,
    revoked: false,
    showGoal: prev?.showGoal ?? true,
    showGiver: prev?.showGiver ?? true,
    showCountdown: prev?.showCountdown ?? true,
    backSoon: prev?.backSoon ?? false,
  }
}

export function verifyOverlayToken(overlay: ShowOverlay | undefined, given: string | null | undefined): boolean {
  if (!overlay || overlay.revoked || !given) return false
  return overlay.token === given
}

export function overlayHrefOf(show: Show): string {
  const token = show.overlay?.token ?? ''
  return token ? `#shows/${show.id}/overlay?t=${encodeURIComponent(token)}` : `#shows/${show.id}/overlay`
}

export interface PublicOverlayState {
  title: string
  state: Show['state']
  showGoal: boolean
  showGiver: boolean
  showCountdown: boolean
  backSoon: boolean
  countdownSec: number | null
  goal: { label: string; current: number; target: number; share: number; stepLabel: string; stepThen: string; reached: boolean } | null
  newestGiver: { who: string; amount: number } | null
  warmth: 0 | 1 | 2 | 3
}

/** Public-only OBS browser source view: zero crew names, zero internal notes, zero logs, zero private URLs. */
export function publicOverlayOf(show: Show, now: number): PublicOverlayState {
  const plan = goalPlanOf(show)
  const gifts = (show.talk ?? []).filter((one) => !one.held && (one.kind === 'gift' || (one.amount ?? 0) > 0)).sort((a, z) => z.at - a.at)
  const newest = gifts[0]
  const start = startedAtOf(show) ?? show.start
  const plannedEnd = start + show.minutes * 60_000
  const countdownSec = show.state === 'planned' || show.state === 'ready'
    ? Math.max(0, Math.round((show.start - now) / 1000))
    : show.state === 'on'
      ? Math.max(0, Math.round((plannedEnd - now) / 1000))
      : null
  const brk = activeBreak(show, now)
  const overlay = show.overlay
  return {
    title: show.title,
    state: show.state,
    showGoal: overlay?.showGoal ?? true,
    showGiver: overlay?.showGiver ?? true,
    showCountdown: overlay?.showCountdown ?? true,
    backSoon: !!(overlay?.backSoon || brk),
    countdownSec,
    goal: show.goal ? {
      label: show.goal.label,
      current: plan.current,
      target: plan.target,
      share: plan.overallShare,
      stepLabel: plan.activeStep?.label ?? show.goal.label,
      stepThen: plan.activeStep?.then ?? '',
      reached: plan.reached,
    } : null,
    newestGiver: newest ? { who: newest.who, amount: Math.round(newest.amount ?? 0) } : null,
    warmth: warmthOf(gifts.map((one) => one.at), now),
  }
}
