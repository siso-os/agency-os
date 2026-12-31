// origin: siso build. My quests of today on the first page: the ring as far as it is, and the one to go for now.
import { useMe } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { HomeCard, put } from '../home/card.tsx'
import { Ring } from './marks.tsx'
import { isDone } from './quests.ts'
import { useMine } from './use-game.ts'
import './quests.css'

const useT = words({ of: 'of {n} quests', all: 'All of today is done', ring: 'Quests done today' }, { of: 'trên {n} nhiệm vụ', all: 'Xong hết việc hôm nay', ring: 'Nhiệm vụ đã xong hôm nay' })
export default function QuestsCard() { return useMe().plain ? null : <Today /> }
function Today() {
  const t = useT(), { mine } = useMine(), all = mine.day.length ? mine.day : [...mine.week, ...mine.month, ...mine.once], done = all.filter((one) => isDone(one.done)).length
  if (!all.length) return null
  return <HomeCard href={to('quests')} icon="Target:action" hue={250} art={<span className="ws-sc-bare"><Ring share={done / all.length} size={76} label={t.ring}><strong>{done}</strong></Ring></span>} figure={String(done)} says={put(t.of, all.length)} line={mine.next && done < all.length ? mine.next.quest.name : t.all} />
}
