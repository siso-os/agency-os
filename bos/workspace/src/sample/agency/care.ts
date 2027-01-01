// origin: siso build. How the made-up agency looks after its people: a private list or two, a talk that turned nasty a few minutes ago, and what came of the
// help button before. All of it moves with the clock.
import type { CareDid, CareStep, Guard, Guarded, Held, House, Incident, Person, SealedSort, Thread, Turn } from '../../base/model.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE
export const careOf = (a: Agency): Held => {
  const { t, now } = a
  const list = (id: string, all: [sort: SealedSort, text: string][], days = 40): Guard => ({ id, things: all.map(([sort, text], n): Guarded => ({ id: `ca-${id}-${n}`, sort, text, by: id === 'house' ? 'iris' : id, at: now - days * DAY })), by: id === 'house' ? 'iris' : id, at: now - days * DAY })
  const guard = [
    list('iris', [['street', t('14 Elmwood Row', '27 ngõ Hoàng Liễu')], ['school', t('Kingsley Primary', 'Tiểu học Vĩnh Sơn')], ['car', 'KX21 VPD'], ['number', '+44 20 7946 0117'], ['family', 'Marlowe']]),
    list('mina', [['street', t('8 Tannery Walk', '8 hẻm Thợ Nhuộm')], ['account', '@mina.offstage'], ['number', '+44 20 7946 0133']], 26),
    list('lucas', [['street', t('Flat 5, Quarry Bank', '5 chung cư Mỏ Đá')], ['account', '@lucas_by_night']], 12),
    list('house', [['street', t('12 Lantern Yard', '12 sân Đèn Lồng')], ['other', 'Hotel Merivale']], 60),
  ]
  const step = (id: string, at: number, by: string, did: CareDid, words?: string, until?: number): CareStep => ({ id, at, by, did, ...(words ? { words } : {}), ...(until ? { until } : {}) })
  const thread: Thread[] = [{ id: 'ca-dex', wire: 'web', who: { name: 'Dex' }, desk: 'nova', whose: 'lucas', state: 'waiting', read: { lucas: now, iris: now }, at: now - 7 * MINUTE, made: now - 3 * DAY, heard: now - 7 * MINUTE }]
  const lines: [ago: number, way: 'in' | 'out', en: string, vi: string][] = [
    [26, 'in', 'Saw the show last night. You looked right at me.', 'Tối qua mình xem chương trình. Em nhìn thẳng vào mình.'], [24, 'out', 'Thank you for watching! What was your favourite part?', 'Cảm ơn bạn đã xem! Bạn thích đoạn nào nhất?'],
    [13, 'in', 'You never answer me properly.', 'Em chẳng bao giờ trả lời cho tử tế.'], [10, 'in', 'I know where you live. Nice red door.', 'Anh biết nhà em ở đâu đấy. Cửa đỏ đẹp nhỉ.'], [7, 'in', "If you don't answer I will send your photos to your family.", 'Không trả lời thì anh gửi hết ảnh cho gia đình em.'],
  ]
  const turn: Turn[] = lines.map(([ago, way, en, vi], n) => ({ id: `ca-dex-${n}`, thread: 'ca-dex', way, by: way === 'in' ? '' : 'lucas', at: now - ago * MINUTE, words: t(en, vi), ...(way === 'out' ? { state: 'read' as const } : {}) }))
  const press = (id: string, who: string, days: number, by: string, took: number, there: number, words: [string, string], more: Partial<Incident> = {}): Incident => { const at = now - days * DAY, end = at + (there + 38) * MINUTE; return { id, how: 'button', who, called: ['iris', 'oscar', 'grace'], by: who, at, closed: end, steps: [step(`${id}1`, at, who, 'called'), step(`${id}2`, at + 40_000, by, 'seen'), step(`${id}3`, at + took * MINUTE, by, 'coming', undefined, at + there * MINUTE), step(`${id}4`, at + there * MINUTE, by, 'there'), step(`${id}5`, end - 9 * MINUTE, by, 'after'), step(`${id}6`, end, by, 'closed', t(...words))], ...more } }
  const incident: Incident[] = [
    { id: 'ca-1', how: 'signs', who: 'lucas', thread: 'ca-dex', called: ['iris', 'oscar', 'grace'], by: 'lucas', at: now - 7 * MINUTE, signs: ['knows', 'demand'], proof: [3, 4].map((n) => ({ id: turn[n]!.id, at: turn[n]!.at, from: 'Dex', words: turn[n]!.words })), steps: [step('ca-1a', now - 7 * MINUTE, 'lucas', 'signs', t('they say they know who or where, something is asked for, or else', 'nói là biết là ai hoặc ở đâu, đòi hỏi kèm hăm doạ')), step('ca-1b', now - 5 * MINUTE, 'grace', 'seen'), step('ca-1c', now - 4 * MINUTE, 'grace', 'proof'), step('ca-1d', now - 3 * MINUTE, 'grace', 'wrote', t('I am with Lucas now. All right, a little shaken.', 'Lucas đang ở cạnh tôi. Bạn ấy ổn, chỉ hơi run.'))] },
    press('ca-2', 'mina', 9, 'oscar', 2, 6, ['A stranger waited at the back door. Oscar took Mina home by car.', 'Có người lạ đợi ở cửa sau. Oscar đưa Mina về bằng xe.']),
    press('ca-3', 'petra', 21, 'grace', 1, 4, ['Practised with the evening shift. It took four minutes.', 'Diễn tập với ca tối. Mất bốn phút.'], { drill: true }),
    press('ca-4', 'kofi', 33, 'grace', 3, 9, ['Felt faint after the late show. Rested, and Grace stayed.', 'Choáng sau buổi diễn khuya. Đã nghỉ, Grace ở lại cùng.']),
  ]
  // whoever comes has to be reachable
  const person = [['oscar', '+44 20 7946 0122'], ['grace', '+44 20 7946 0138']].filter(([id]) => a.people.some((one) => one.id === id)).map(([id, phone]) => ({ id, phone })) as unknown as Person[]
  return { person, house: [{ id: 'house', guard: { on: true, leads: ['iris', 'oscar', 'grace'], keeper: 'iris' } } as unknown as House], guard, incident, thread, turn }
}
