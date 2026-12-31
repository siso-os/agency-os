// origin: siso build. What every page of the starter can reach: the business, its records as they stand now, who is looking, and
// the few things a page may do. Here the records live in memory; put your API behind the same four functions.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { formatMoneyShort, useToast } from '@siso-blocks/ui'
import { GROUNDS, PEOPLE, StageMark, ledger, madeUpWork, standing, starterPlan, type BackdropValue, type GamePlan, type Standing } from '@siso-blocks/bos'
import type { Business, Person, Rec } from './business.ts'
import { WORDS, type Words } from './words.ts'

export interface Desk {
  b: Business
  t: Words
  me: Person
  recs: Rec[]
  person: (id: string) => Person
  photo: (id: string) => string | undefined
  /** How a record stands, drawn. */
  mark: (rec: Rec) => ReactNode
  move: (id: string, stage: string, before?: string | null) => void
  add: (rec: Omit<Rec, 'id'>) => void
  go: (path: string) => void
  href: (path: string) => string
  say: (title: string, description?: string) => void
  ground: BackdropValue
  setGround: (next: BackdropValue | null) => void
  picked: BackdropValue | null
  short: (amount: number) => string
  game: { plan: GamePlan; mine: Standing; lines: ReturnType<typeof ledger> }
  asks: Business['asks']
  answer: (id: string) => void
}
const Context = createContext<Desk | null>(null)
export function useDesk(): Desk {
  const desk = useContext(Context)
  if (!desk) throw new Error('useDesk() is used outside <DeskProvider>')
  return desk
}
export const picture = (name: string | undefined) => (name ? PEOPLE.find((one) => one.name === name)?.url ?? (name.includes('/') ? name : undefined) : undefined)

export function DeskProvider({ business: b, base, children }: { business: Business; /** What stands before every path: "#/". */ base: string; children: ReactNode }) {
  const [recs, setRecs] = useState(b.recs), [asks, setAsks] = useState(b.asks), [picked, setGround] = useState<BackdropValue | null>(null)
  const { toast } = useToast(), t = WORDS[b.lang]
  const say = useCallback((title: string, description?: string) => void toast({ type: 'success', title, description }), [toast])
  const game = useMemo(() => {
    const plan = starterPlan({ locale: b.lang, zone: b.zone }), lines = ledger(madeUpWork(b.people.map((one) => one.id), new Date().toISOString().slice(0, 10)), plan)
    return { plan, lines, mine: standing(lines, plan, b.people[0]!.id, new Date()) }
  }, [b])
  const desk = useMemo<Desk>(() => {
    const person = (id: string) => b.people.find((one) => one.id === id) ?? b.people[0]!, ground = GROUNDS.find((one) => one.name === b.ground) ?? GROUNDS[0]!
    return {
      b, t, me: b.people[0]!, recs, person, photo: (id) => picture(person(id).photo), game, asks, say, picked, setGround,
      mark: (rec) => { const stage = b.stages.find((one) => one.id === rec.stage)!; return <StageMark name={stage.label} share={stage.share} kind={stage.kind} /> },
      move: (id, stage, before = null) => setRecs((now) => {
        const moved = now.find((one) => one.id === id), rest = now.filter((one) => one.id !== id)
        if (!moved) return now
        const at = before ? rest.findIndex((one) => one.id === before) : rest.length
        return [...rest.slice(0, at), { ...moved, stage }, ...rest.slice(at)]
      }),
      add: (rec) => setRecs((now) => [{ ...rec, id: nextCode(now) }, ...now]),
      go: (path) => { location.hash = `${base}${path}` }, href: (path) => `${base}${path}`,
      ground: picked ?? { kind: 'picture', url: ground.url, side: ground.side, alt: '' }, short: formatMoneyShort,
      answer: (id) => setAsks((now) => now.filter((one) => one.id !== id)),
    }
  }, [b, t, recs, asks, game, say, picked, base])
  return <Context.Provider value={desk}>{children}</Context.Provider>
}
/** The next code after the largest one: "R-1042" after "R-1041". */
function nextCode(recs: Rec[]): string {
  const [, head = '', last = '0'] = recs.map((one) => /^(.*?)(\d+)$/.exec(one.id)).filter((one) => one !== null).sort((a, z) => Number(z[2]) - Number(a[2]))[0] ?? []
  return `${head}${String(Number(last) + 1).padStart(last.length, '0')}`
}
