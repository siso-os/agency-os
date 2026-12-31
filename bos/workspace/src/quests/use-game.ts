// origin: siso build. Hears everything a quest is counted from, so that the page moves with the work.
import { useAll, useBox, useMe } from '../base/box.ts'
import type { Kind } from '../base/model.ts'
import { mineOf, todayFor } from './quests.ts'
import { rhythmOf } from '../wins/work.ts'

const FROM = ['quest', 'questdone', 'questswap', 'treat', 'row', 'round', 'turn', 'thanks', 'duty', 'order', 'person', 'leave', 'house', 'department', 'show', 'reach', 'known', 'handover', 'commission'] as const satisfies readonly Kind[]
export function useGame() { const box = useBox(); for (const one of FROM) useAll(one); return { box, today: todayFor(box) } }
export function useMine() { const { box, today } = useGame(), me = useMe(); return { box, me, today, mine: mineOf(box, me.id), rhythm: rhythmOf(box, me.id) } }
