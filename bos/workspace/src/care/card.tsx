// origin: siso build. Who called for help and has nobody yet, on the first page. With nobody calling it says nothing.
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { CardPeople, HomeCard } from '../home/card.tsx'
import { forLong } from './words.ts'
import { stateOf } from './acts.ts'

const useT = words({ one: 'person needs care', open: 'people need care', wait: 'Nobody has answered for {time}', seen: 'Somebody is on it, {time}' }, { one: 'người cần giúp', open: 'người cần giúp', wait: 'Chưa ai trả lời, {time}', seen: 'Đã có người lo, {time}' })
export default function CareCard() {
  const t = useT(), box = useBox(), { lang } = useHouse(), people = usePeople(), all = useAll('incident'), now = useNow(30_000)
  const open = all.filter((one) => !one.closed && !one.drill).sort((a, z) => a.at - z.at), who = [...new Set(open.map((one) => one.who))].flatMap((id) => people.get(id) ?? box.one('person', id) ?? [])
  if (!open.length) return null
  const alone = open.find((one) => stateOf(one).is === 'calling'), first = alone ?? open[0]!
  return <HomeCard href={open.length === 1 ? to('care', 'case', first.id) : to('care')} icon={alone ? 'BellRing:crit' : 'ShieldCheck:action'} hue={alone ? 20 : 215} art={<CardPeople who={who} />} figure={String(who.length)} says={who.length === 1 ? t.one : t.open} line={(alone ? t.wait : t.seen).replace('{time}', forLong(now - first.at, lang))} />
}
