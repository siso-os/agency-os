// origin: own build. Which shape a quest is cut in. The shapes themselves are the paper parts' (`papercut`).
import { cutNamed, type Cut } from '@siso-blocks/bos/papercut/cuts'
import type { Quest, QuestWork } from '../base/model.ts'

const OF: Record<QuestWork, Cut> = { task: 'tick', check: 'board', answer: 'bubble', line: 'bubble', order: 'parcel', cover: 'umbrella', thanks: 'heart', clean: 'sun', show: 'mic', reach: 'plane', known: 'door', handover: 'key', commission: 'button' }
/** What whoever made it chose, else what it counts, else a star. */
export const cutOf = ({ cut, counts }: Pick<Quest, 'cut' | 'counts'>): Cut => (cutNamed(cut) ? cut : counts.by === 'app' ? OF[counts.what] ?? 'star' : 'star')
