// origin: siso build. Computes live stats and figure summaries for one or all departments from the shared workspace data.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import type { BuildingRoom, RoomId } from '@siso-blocks/bos/rooms'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Department, Person } from '../base/model.ts'
import { useSpots } from '../live/live.ts'
import { useAsks } from '../modules.tsx'
import { answerTo, valueOf } from '../numbers/facts.ts'
import { standingOf } from '../numbers/goals.ts'
import { titleOf } from '../numbers/names.ts'
import {
  DEPT_ROOM_IDS,
  asksForDept,
  comingNextInDept,
  deptOfPerson,
  formatDelta,
  goalsForDept,
  lateInDept,
  membersOfDept,
  openTasksCount,
  pickFigureRef,
  presentCount,
  roomStateOf,
  sortedDepts,
  winsForDept,
  type ComingNextEntry,
  type DeptRoomId,
  type DeptStats,
} from './engine.ts'
import { useDeptT } from './words.ts'

export const asRoomId = (id: string | undefined): RoomId =>
  (DEPT_ROOM_IDS as readonly string[]).includes(id ?? '') ? (id as DeptRoomId) : 'sales'

export interface FullDeptData {
  stats: DeptStats
  members: Person[]
  head?: Person
  onNowEntries: ReturnType<typeof presentCount>['entries']
  comingNext: ComingNextEntry[]
  asks: ReturnType<typeof useAsks>
  late: ReturnType<typeof lateInDept>
  goals: ReturnType<typeof goalsForDept>
  wins: ReturnType<typeof winsForDept>
  figureHref?: string
  figureLastWeek?: string
  figureSeries?: number[]
}

export function useAllDeptData(): FullDeptData[] {
  const box = useBox()
  const house = useHouse()
  const t = useDeptT()
  const now = useNow(60_000)
  const depts = useAll('department')
  const people = useAll('person')
  const duties = useAll('duty')
  const tables = useAll('table')
  const rows = useAll('row')
  const goals = useAll('goal')
  const cards = useAll('card')
  const thanks = useAll('thanks')
  const spots = useSpots()
  const allAsks = useAsks()

  return useMemo(() => {
    const ordered = sortedDepts(depts)
    const membersByDept = new Map(ordered.map((d) => [d.id, membersOfDept(d, people, ordered)]))
    const allAssignedIds = new Set<string>()
    for (const list of membersByDept.values()) for (const p of list) allAssignedIds.add(p.id)
    return ordered.map((dept): FullDeptData => {
      const members = membersByDept.get(dept.id) ?? []
      const head = dept.head ? people.find((one) => one.id === dept.head && !one.left) : undefined
      const { count: onNow, entries: onNowEntries } = presentCount(members, duties, spots, now)
      const comingNext = comingNextInDept(members, duties, now, 4)
      const asks = asksForDept(dept, allAsks, members, allAssignedIds)
      const late = lateInDept(tables, rows, members, now)
      const openTasks = openTasksCount(tables, rows, members)
      const deptGoals = goalsForDept(goals, members)
      const wins = winsForDept(thanks, members)

      let figure = '—'
      let figureLabel: string | undefined
      let figureDelta: DeptStats['figureDelta']
      let figureHref: string | undefined
      let figureLastWeek: string | undefined
      let figureSeries: number[] | undefined

      const ref = pickFigureRef(dept, cards, goals, members)
      if (ref?.kind === 'goal') {
        const st = standingOf(box, ref.goal, now)
        if (st) {
          figure = st.unit.whole(st.value)
          figureLabel = ref.goal.name
          const turns = st.turns.slice(-8)
          const prev = turns.length >= 2 ? turns[turns.length - 2]!.value : null
          if (prev !== null) figureLastWeek = st.unit.whole(prev)
          figureDelta = prev !== null ? formatDelta(st.value, prev) : formatDelta(st.value, st.should > 0 ? st.should : null)
          const read = turns.flatMap((one) => one.value ?? [])
          if (read.length >= 2 && read.some((one) => one > 0)) {
            figureSeries = read
          }
          figureHref = `#/numbers/goal/${encodeURIComponent(ref.goal.id)}`
        }
      } else if (ref?.kind === 'card') {
        const ans = answerTo(box, { ...ref.card.ask, step: 'week', many: 8 }, now)
        if (ans) {
          const val = ans.dots.at(-1)?.value ?? valueOf(ans.facts, ans.unit, false)
          const prev = ans.dots.length >= 2 ? ans.dots[ans.dots.length - 2]!.value : null
          if (val !== null) {
            figure = ans.unit.whole(val)
            figureLabel = titleOf(box, ref.card, house.lang)
            if (prev !== null) figureLastWeek = ans.unit.whole(prev)
            figureDelta = formatDelta(val, prev)
            const read = ans.dots.flatMap((one) => one.value ?? [])
            if (read.length >= 2 && read.some((one) => one > 0)) {
              figureSeries = read
            }
            figureHref = `#/numbers/card/${encodeURIComponent(ref.card.id)}`
          }
        }
      } else if (openTasks !== null) {
        figure = String(openTasks)
        figureLabel = t.late === 'Trễ' ? 'việc đang mở' : 'open tasks'
      }

      const state = roomStateOf({ onNow, waiting: asks.length, late: late.length, members: members.length })
      const issue = late.length > 0
        ? t.wrongLate.replace('{n}', String(late.length))
        : asks.length >= 3
          ? t.wrongWaits.replace('{n}', String(asks.length))
          : !head
            ? t.wrongNoHead
            : members.length === 0
              ? t.wrongEmpty
              : undefined

      return {
        stats: {
          dept,
          members: members.length,
          onNow,
          waiting: asks.length,
          late: late.length,
          openTasks,
          hasHead: !!head,
          figure,
          figureDelta,
          figureLabel,
          issue,
          state,
        },
        members,
        head,
        onNowEntries,
        comingNext,
        asks,
        late,
        goals: deptGoals,
        wins,
        figureHref,
        figureLastWeek,
        figureSeries,
      }
    })
  }, [box, house.lang, t, now, depts, people, duties, tables, rows, goals, cards, thanks, spots, allAsks])
}

export function toBuildingRoom(data: FullDeptData, t: ReturnType<typeof useDeptT>): BuildingRoom {
  const { stats } = data
  const says = stats.issue
    ?? (stats.waiting > 0
      ? t.waitCount.replace('{n}', String(stats.waiting))
      : stats.onNow > 0
        ? `${stats.onNow} ${t.onNow.toLowerCase()}`
        : t.quietDept)
  return {
    id: stats.dept.id,
    name: stats.dept.name,
    room: asRoomId(stats.dept.room),
    people: Math.max(0, Math.min(4, stats.onNow || (stats.members > 0 ? 1 : 0))),
    state: stats.state,
    figure: stats.figure,
    says,
  }
}

export function usePersonDept(person: Person | undefined): Department | undefined {
  const depts = useAll('department')
  const people = useAll('person')
  return useMemo(() => deptOfPerson(depts, person, people), [depts, person, people])
}
