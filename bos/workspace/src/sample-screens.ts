// origin: siso build. Two screens of the made-up company, just as their sentences lay them out (screens/make.ts): one that people work on
// all day, and one that an agent made for the wall, which nobody has opened to the others yet.
import type { Lang, Part, PartOf, Screen } from './base/model.ts'

const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
type Said = [what: PartOf, wide: number, tall?: true]
const deskOf = (lang: Lang): Said[] => [
  [{ is: 'press', words: say(lang, 'New company', 'Thêm công ty'), does: { way: 'row', table: 'companies' } }, 12],
  [{ is: 'press', words: say(lang, 'A visitor is here', 'Có khách đến'), does: { way: 'say', room: 'everyone', words: say(lang, 'A visitor is here', 'Có khách đến') } }, 12],
  [{ is: 'press', words: say(lang, 'Clock in', 'Chấm công vào'), does: { way: 'clock' } }, 12],
  [{ is: 'team' }, 4, true], [{ is: 'waits' }, 4, true], [{ is: 'today' }, 4, true],
  [{ is: 'rows', table: 'companies', as: 'queue', tests: [{ field: 'stage', is: 'is', value: ['new'] }], sort: { field: 'last' } }, 6, true],
  [{ is: 'picked', table: 'companies' }, 6, true],
]
const WALL: Said[] = [
  [{ is: 'number', ask: { of: 'table', table: 'projects', tests: [{ field: 'state', is: 'is', value: ['stuck'] }] }, as: 'number' }, 3],
  [{ is: 'number', ask: { of: 'table', table: 'tasks', tests: [{ field: 'due', is: 'late' }] }, as: 'number' }, 3],
  [{ is: 'number', ask: { of: 'money', figure: 'in', step: 'month' } }, 6],
  [{ is: 'rows', table: 'projects', as: 'board', tests: [], sort: { field: 'until' }, group: 'state' }, 12, true],
  [{ is: 'rows', table: 'tasks', as: 'tickets', tests: [{ field: 'state', is: 'not', value: ['done'] }], sort: { field: 'due' } }, 8, true],
  [{ is: 'team' }, 4, true],
]
export function screens(at: (days: number) => number, lang: Lang = 'en'): { screen: Screen[]; part: Part[] } {
  const parts = (screen: string, by: string, when: number, all: Said[]) => all.map(([what, wide, tall], n): Part => ({ id: `${screen}-${n}`, screen, order: n + 1, what, wide, ...(tall ? { tall } : {}), by, at: when }))
  return {
    screen: [{ id: 'desk', name: say(lang, 'Reception', 'Lễ tân'), icon: 'Store:action', ground: 'clean lobby', order: 1, top: true, by: 'ines', at: at(-6) }, { id: 'shop', name: say(lang, 'On the wall', 'Màn hình chung'), icon: 'ChartPie:info', ground: 'terrazzo and brass', order: 2, draft: true, by: 'penny', at: at(-2) }],
    part: [...parts('desk', 'ines', at(-6), deskOf(lang)), ...parts('shop', 'penny', at(-2), WALL)],
  }
}
