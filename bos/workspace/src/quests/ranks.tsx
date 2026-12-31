// origin: siso build. The table of a week: teams first, for each person in them; then people, the first three in the middle, the others beside them, you always in sight.
import { useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp, UserRound } from 'lucide-react'
import { addDays } from '@siso-blocks/bos'
import { formatNumber } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useHouse, useMe } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { BYS, nextSort, shape, sorted, tableOf, type By, type Column, type PersonRow, type Sort, type TeamRow } from './table.ts'
import { useGame } from './use-game.ts'
import { dayWord, fill, useSay } from './words.ts'

const useT = words(
  { lead: '{team} leads this week', level: '{teams} share the lead', first: 'A new week', firstLine: 'The first quest done puts a name here.', teams: 'Teams', people: 'People', each: 'for each person', place: 'Place', name: 'Name', points: 'Points', quests: 'Quests', tasks: 'Tasks', answers: 'Answers', you: 'You', more: '{n} more', all: 'Show all', tie: 'shared', unknown: 'Cannot be read', unknownLine: 'Your role does not show you all of what this table counts, so it says nothing here.', sold: '{sum} sold', soldNot: 'Sales cannot be read', left: '{n} days left|{n} day left', last: 'The last day' },
  { lead: '{team} dẫn đầu tuần này', level: '{teams} cùng dẫn đầu', first: 'Một tuần mới', firstLine: 'Ai xong nhiệm vụ đầu tiên sẽ có tên ở đây.', teams: 'Các nhóm', people: 'Từng người', each: 'mỗi người', place: 'Hạng', name: 'Tên', points: 'Điểm', quests: 'Nhiệm vụ', tasks: 'Việc', answers: 'Trả lời', you: 'Bạn', more: 'còn {n} người', all: 'Xem hết', tie: 'đồng hạng', unknown: 'Không đọc được', unknownLine: 'Vai trò của bạn không thấy hết những gì bảng này đếm, nên ở đây không nói gì.', sold: 'bán được {sum}', soldNot: 'Không đọc được doanh số', left: 'còn {n} ngày|còn {n} ngày', last: 'Ngày cuối' },
)
const FITS = 7
const n = (value: number | null) => (value === null ? '–' : formatNumber(value))
export function Ranks() {
  const t = useT(), { box, today } = useGame(), me = useMe(), [sort, setSort] = useState<Sort | null>(null), [whole, setWhole] = useState(false), is = tableOf(box, me.id), has = is.people.filter((one) => one.place !== null), left = Math.round((Date.parse(is.to) - Date.parse(today)) / 86_400_000)
  if (is.unknown) return <Nothing under scene="team-table" title={t.unknown} line={t.unknownLine} />
  if (!has.length) return <Nothing under scene="team-table" title={t.first} line={t.firstLine} />
  const top = is.teams.filter((one) => one.place === 1), { stand, list, more, you } = shape(is.people, me.id, whole ? Infinity : FITS), shown = BYS.filter((by) => by === is.by || has.some((one) => one[by])), rows = sort ? sorted(has, sort) : list, press = (by: Column) => setSort(nextSort(sort, by))
  return <div className="ws-quest-table">
    <p className="ws-quest-lead"><strong>{fill(top.length === 1 ? t.lead : t.level, { team: top[0]?.team ?? '', teams: top.map((one) => one.team).join(', ') })}</strong><span>{dayWord(is.from, { day: 'numeric', month: 'short' })} – {dayWord(addDays(is.from, 6), { day: 'numeric', month: 'short' })}, {left ? fill(t.left.split('|')[left === 1 ? 1 : 0]!, { n: left }) : t.last}</span></p>
    <section><h2>{t.teams}<small>{t[is.by]}, {t.each}</small></h2><ol className="ws-quest-teams">{is.teams.map((one) => <TeamLine key={one.team} one={one} most={is.teams[0]?.each ?? 1} mine={one.team === me.team} />)}</ol></section>
    <section className="ws-quest-people" data-stand={!sort && stand.length ? '' : undefined}><h2>{t.people}</h2>
      {!sort && stand.length ? <ol className="ws-quest-stand">{stand.map((one, at) => <li key={one.who} data-at={at + 1} data-place={one.place} data-me={one.who === me.id || undefined}><Face one={one} size={one.place === 1 ? 72 : 56} /><b>{one.who === me.id ? t.you : <Name one={one} />}</b><span>{n(one[is.by])}</span><i><strong>{one.place}</strong>{one.shares > 1 ? <small>{t.tie}</small> : null}</i></li>)}</ol> : null}
      {rows.length || you ? <table><thead><tr><th scope="col">{t.place}</th>{(['name', ...shown] as Column[]).map((by) => <th key={by} scope="col" data-by={by} data-main={by === is.by || undefined} aria-sort={sort?.by === by ? (sort.way === 'down' ? 'descending' : 'ascending') : undefined}><button type="button" onClick={() => press(by)}>{t[by]}{sort?.by === by ? sort.way === 'down' ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" /> : null}</button></th>)}</tr></thead>
        <tbody>{rows.map((one) => <Line key={one.who} one={one} shown={shown} by={is.by} me={me.id} />)}{!sort && you ? <Line one={you} shown={shown} by={is.by} me={me.id} pinned /> : null}</tbody></table> : null}
      {!sort && more ? <button type="button" className="ws-quiet" onClick={() => setWhole(true)}>{t.all}, {fill(t.more, { n: more })}</button> : null}
    </section>
  </div>
}
function TeamLine({ one, most, mine }: { one: TeamRow; most: number; mine: boolean }) {
  const t = useT(), { currency } = useHouse()
  return <li data-first={one.place === 1 || undefined} data-mine={mine || undefined}><em>{one.place ?? ''}</em><b>{one.team}</b><i style={{ '--share': most ? (one.each ?? 0) / most : 0 } as CSSProperties} aria-hidden="true" /><strong>{one.each === null ? '–' : one.each ? formatNumber(one.each) : ''}</strong>{one.sales === undefined ? null : <small>{one.sales === null ? t.soldNot : fill(t.sold, { sum: minor(one.sales, currency, undefined, true) })}</small>}</li>
}
const Face = ({ one, size }: { one: PersonRow; size: number }) => (one.person ? <Who person={one.person} size={size} /> : <span className="ws-quest-nobody" style={{ inlineSize: size, blockSize: size }}><UserRound aria-hidden="true" /></span>)
function Name({ one }: { one: PersonRow }) { const say = useSay(); return one.person ? <>{one.person.name}</> : <>{say.somebody}{one.team ? ` ${fill(say.in, { team: one.team })}` : ''}</> }
function Line({ one, shown, by, me, pinned }: { one: PersonRow; shown: By[]; by: By; me: string; pinned?: boolean }) {
  const t = useT(), mine = one.who === me
  return <tr data-me={mine || undefined} data-pinned={pinned || undefined}><td>{one.place}</td><th scope="row"><span><Face one={one} size={32} /><span>{mine ? t.you : <Name one={one} />}</span></span></th>{shown.map((each) => <td key={each} data-by={each} data-main={each === by || undefined}>{n(one[each])}</td>)}</tr>
}
