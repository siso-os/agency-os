// origin: siso build. One press for whoever is given a part of something: it asks for the rest on the desk where owners say yes or no, with the page it is about.
// What stands there afterwards is read from that question: it was asked when it is kept, it has left when it reached the server, and an answer is one.
import { useSyncExternalStore } from 'react'
import { KeyRound } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { called } from '../base/called.ts'
import { isOwner, works } from '../base/line.ts'
import type { Closed } from '../base/reading.ts'
import { to, when, words } from '../base/words.ts'
import { useNames } from '../modules.tsx'
import { pageOn } from '../roles/pages.ts'
import { PART_NAMES } from '../roles/refused.ts'
import { keeperOf, roleSees } from '../roles/sees.ts'
import { PART } from '../roles/things.ts'
import { askWords } from './ask.ts'
import { isOpen, submitReport } from './snags.ts'

/** An answer is news for so long. */
const DAYS = 14 * 86_400_000
const useT = words(
  { ask: 'Ask {who} to open it for me', asked: 'You asked {who}, {when}.', waits: 'Your question to {who} has not left yet. It goes out by itself.', answered: '{who} answered, {when}.', see: 'See what you asked', read: 'Read the answer', limit: 'You reached today’s limit of 30 messages to the owners. Try again tomorrow.' },
  { ask: 'Nhờ {who} mở cho tôi', asked: 'Đã nhờ {who}, {when}.', waits: 'Chưa gửi được cho {who}. Khi có mạng sẽ tự gửi.', answered: '{who} đã trả lời, {when}.', see: 'Xem lại lời nhờ', read: 'Đọc trả lời', limit: 'Hôm nay bạn đã gửi đủ 30 tin cho chủ. Hãy thử lại vào ngày mai.' },
)
export default function AskToOpen({ of }: { of: Closed }) {
  const box = useBox(), t = useT(), me = useMe(), { lang } = useHouse(), names = useNames(), { toast } = useToast(), snags = useAll('snag'), people = useAll('person'), kinds = of.of ?? []
  // Whoever has all of it, when they may change what others see; else an owner.
  const who = [keeperOf(box, me.id, kinds, true), ...people].find((one) => !!one && one.id !== me.id && works(one) && isOwner(one))
  // What a role calls them, each once: the switch that has to be turned, and not the kinds of rows behind it.
  const asks = askWords(lang, [...new Set(kinds.flatMap((kind) => { const part = PART[kind], name = part && PART_NAMES[part]; return name && roleSees(box, me, [kind]) !== 'all' ? [name[lang === 'vi' ? 1 : 0]] : [] }))])
  const said = snags.filter((one) => one.how === 'said' && one.by === me.id && one.words === asks && (isOpen(one) || (one.settled ?? 0) > Date.now() - DAYS)).sort((a, z) => z.at - a.at)[0], waits = useSyncExternalStore(box.subscribe, () => !!said && box.isWaiting('snag', said.id))
  // An owner may keep the desk itself from somebody: they could not read the answer.
  if (!who || !works(me) || !pageOn(box, 'problems', me)) return null
  const open = !!said && isOpen(said), line = said ? <p role="status">{(open ? (waits ? t.waits : t.asked) : t.answered).replace('{who}', called(who)).replace('{when}', when(open ? said.at : said.settled!))} <a href={to('problems', said.id)}>{open ? t.see : t.read}</a></p> : null
  const ask = () => { const page = location.hash || to('home'); if (!submitReport(box, { words: asks, page, title: names(page.split('/')[1] ?? '') || undefined }).ok) toast({ type: 'error', title: t.limit }) }
  return <>{line}{open ? null : <Button variant="outline" onClick={ask}><KeyRound aria-hidden="true" />{t.ask.replace('{who}', called(who))}</Button>}</>
}
