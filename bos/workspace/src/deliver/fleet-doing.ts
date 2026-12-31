// origin: siso build. What can be done with a trip, a stop, a cost, a vehicle and a paper once it stands there: what is being asked, what is sent, and how the
// page knows that the server has it. The pages only draw these.
import { useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { formatNumber, go } from '../base/words.ts'
import { addReceipt, answerCost, answerStop, callOffTrip, dropPaper, finishTrip, reopenStop, startTrip, turnVehicle } from './fleet-acts.ts'
import { issueSays } from './fleet-no.ts'
import { useF } from './fleet-say.ts'
import { kmOf, useStep } from './fleet-step.ts'
import type { CostView, TripView } from './fleet-use.ts'
import type { FleetStop, FleetTrip, Vehicle } from './kinds.ts'
import { fill } from './say.ts'

/** One cost: yes, no with a reason, taken back by its writer, or one more picture of the receipt. The question stands in the address, so a link and the back key reach it. */
export function useCostSteps({ one, answers, mine }: CostView, no: boolean) {
  const box = useBox(), t = useF(), step = useStep(), [why, setWhy] = useState(''), [more, setMore] = useState<string[]>([])
  const now = () => box.one('fleetCost', one.id), back = mine && !answers, close = () => { setWhy(''); step.clear(); go('deliver', 'fleet', 'cost', one.id) }
  return {
    step, asks: no && (answers || mine || step.busy), ask: () => go('deliver', 'fleet', 'cost', one.id, 'no'), close, why, setWhy: (to: string) => { setWhy(to); step.clear() }, more, setMore: (to: string[]) => { setMore(to); step.clear() }, /** I wrote it, so I cannot answer it: I can take it back. */ back,
    yes: () => void step.run({ act: () => answerCost(box, one.id, true), stands: () => now()?.state === 'approved', says: t.approved }),
    say: () => void step.run({ act: () => answerCost(box, one.id, false, why.trim() || (back ? t.takenByWriter : '')), stands: () => now()?.state === 'declined', says: back ? t.tookBack : t.rejected, then: () => setWhy('') }),
    add: () => void step.run({ act: () => addReceipt(box, one.id, more), stands: () => !!now()?.papers?.some((paper) => `kept:${paper.id}` === more[0]), says: t.receiptAdded, then: () => setMore([]) }),
  }
}

export type Doing = 'start' | 'finish' | 'off'
/** One trip: started and ended with the clock, or called off with a reason. */
export function useTripSteps({ one, issues, block, held }: TripView) {
  const box = useBox(), { lang } = useHouse(), t = useF(), step = useStep(), [doing, setDoing] = useState<Doing>(), [clock, setClock] = useState(''), [why, setWhy] = useState(''), [knows, setKnows] = useState(false)
  const papers = issues.map((issue) => issueSays(lang, issue)).join(', '), is = (state: FleetTrip['state']) => () => box.one('fleetTrip', one.id)?.state === state, close = () => setDoing(undefined)
  const acts: Record<Doing, () => void> = {
    start: () => void step.run({ act: () => startTrip(box, one.id, { km: kmOf(clock), ...(knows ? { warning: papers } : {}) }), stands: is('running'), says: t.started, then: close }),
    finish: () => void step.run({ act: () => finishTrip(box, one.id, kmOf(clock)), stands: is('done'), says: fill(t.finished, { n: formatNumber(kmOf(clock) - (one.kmStart ?? 0)) }), then: close }),
    off: () => void step.run({ act: () => callOffTrip(box, one.id, why), stands: is('cancelled'), says: t.calledOff, then: close }),
  }
  return {
    step, doing, open: (next?: Doing) => { setDoing(next); setClock(''); setWhy(''); step.clear() }, act: () => { if (doing) acts[doing]() }, papers, /** It cannot leave: the button says so before it is pressed. */ stuck: !!held || (block && issues.length > 0),
    clock, setClock: (to: string) => { setClock(to); step.clear() }, why, setWhy: (to: string) => { setWhy(to); step.clear() }, knows, setKnows: (to: boolean) => { setKnows(to); step.clear() },
  }
}
/** One stop of a trip on the road: brought, or not and why, or wrongly pressed. */
export function useStopSteps(trip: FleetTrip, stop: FleetStop) {
  const box = useBox(), t = useF(), step = useStep(), [asks, setAsks] = useState(false), [why, setWhy] = useState(''), now = () => box.one('fleetTrip', trip.id)?.stops.find((one) => one.id === stop.id)?.state
  return {
    step, asks, ask: () => setAsks(true), close: () => { setAsks(false); step.clear() }, why, setWhy: (to: string) => { setWhy(to); step.clear() }, phone: box.one('parcel', stop.parcel)?.to.phone,
    answer: (delivered: boolean) => void step.run({ act: () => answerStop(box, trip.id, stop.id, { delivered, why }), stands: () => now() === (delivered ? 'delivered' : 'failed'), says: t.stopSaved, then: () => setAsks(false) }),
    reopen: () => void step.run({ act: () => reopenStop(box, trip.id, stop.id), stands: () => now() === 'waiting', says: t.stopSaved }),
  }
}

/** A vehicle to the workshop, back in use, or out of it. */
export function useTurn(id: string) {
  const box = useBox(), t = useF(), step = useStep()
  return { step, turn: (state: Vehicle['state']) => void step.run({ act: () => turnVehicle(box, id, state), stands: () => box.one('vehicle', id)?.state === state, says: t.saved }) }
}
/** A paper that was written down wrongly goes, after asking once. */
export function useDrop(vehicle: string, paper: string | undefined) {
  const box = useBox(), t = useF(), step = useStep(), [asks, setAsks] = useState(false)
  return { step, asks, setAsks, drop: () => { if (paper) void step.run({ act: () => dropPaper(box, vehicle, paper), stands: () => !box.one('vehicle', vehicle)?.papers.some((one) => one.id === paper), says: t.dropped }) } }
}
