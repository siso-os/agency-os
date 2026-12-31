// origin: siso build. A second look at the door. Before a password of the house, somebody's pay or a bank account is shown, whoever sits at the page shows
// again that it is them: their password, or the code from their app. It holds ten minutes, for this browser only. A try is counted
// before it is looked at; after five wrong ones in a quarter of an hour that person waits, in whichever browser. It ends by itself.
import type { Sure } from '../base/model.ts'
import type { Keep } from './sql.ts'
import { Shut, type Ways } from './ways.ts'

export const LASTS = 10 * 60_000, FREE = 5, SPAN = 15 * 60_000
const KEY = 'limits/sure'
export async function openSure({ keep: { secrets }, ways, say, turned }: { keep: Pick<Keep, 'secrets'>; ways: Pick<Ways, 'guarded' | 'shows' | 'hasStep'>; say: (en: string, vi: string) => string; /** What this session is shown is more or less than a moment ago. */ turned(session: string): void }, now = () => Date.now()) {
  const good = new Map<string, { person: string; until: number }>(), tries = new Map<string, { at: number }[]>()
  const saved = JSON.parse((await secrets.get(KEY)) ?? '[]') as [string, number[]][]
  for (const [person, times] of saved) tries.set(person, times.map(at => ({ at })))
  const save = () => secrets.put(KEY, JSON.stringify([...tries].map(([person, marks]) => [person, marks.map(mark => mark.at)])))
  const until = (session: string | undefined, person: string) => { const one = session ? good.get(session) : undefined; return one && one.person === person && one.until > now() ? one.until : 0 }
  const holds = (session: string, person: string) => { good.set(session, { person, until: now() + LASTS }); turned(session) }
  return {
    until, holds,
    /** Pay and accounts are held back: they have a password, and have not shown it here lately. */
    shut: (session: string | undefined, person: string) => ways.guarded(person) && !until(session, person),
    async stands(session: string, person: string): Promise<Sure> { return { asks: ways.guarded(person), code: await ways.hasStep(person), until: until(session, person) } },
    async prove(session: string, person: string, given: { word: string } | { code: string }, verify?: () => Promise<boolean>): Promise<void> {
      const at = now(), had = (tries.get(person) ?? []).filter((one) => at - one.at < SPAN)
      if (had.length >= FREE) { const wait = had[0]!.at + SPAN - at, many = Math.max(1, Math.ceil(wait / 60_000)); throw new Shut(429, say(`Five wrong tries. Wait ${many === 1 ? 'a minute' : `${many} minutes`}, then try again.`, `Sai năm lần. Hãy đợi ${many} phút rồi thử lại.`), wait) }
      const mark = { at }
      tries.set(person, [...had, mark]); await save()
      let valid: boolean
      try { valid = await (verify ? verify() : ways.shows(person, given)) }
      catch (error) {
        const current = tries.get(person)
        if (current) { tries.set(person, current.filter(one => one !== mark)); await save() }
        throw error
      }
      if (!valid) throw new Shut(403, 'word' in given ? say('That is not your password.', 'Đây không phải mật khẩu của bạn.') : say('That code is not right. Take the one the app shows now.', 'Mã chưa đúng. Hãy dùng mã ứng dụng đang hiện.'))
      tries.delete(person); await save(); holds(session, person)
    },
    /** Signed out. */
    ends: (session: string) => { good.delete(session) },
    /** Those whose ten minutes are over hear of it. */
    look() { for (const [session, one] of good) if (one.until <= now()) { good.delete(session); turned(session) } },
  }
}
