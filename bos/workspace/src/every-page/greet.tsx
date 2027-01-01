// origin: siso build. The question a round opens with, and comes back to: your own pages, or the app as one of your team has it.
import { use, useEffect, useState } from 'react'
import { ArrowRight, Check, Link, Play } from 'lucide-react'
import { LogoMark } from '@siso-blocks/bos'
import { Button, Dialog, DialogContent, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { Glyph } from '../base/glyph.tsx'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Faces, Ground } from '../base/parts.tsx'
import { isWorld } from '../base/sky/worlds.ts'
import { words } from '../base/words.ts'
import { ModulesContext } from '../modules.tsx'
import { useAs, useSeeAs } from '../roles/door.ts'
import { turnRound, type Round } from './ask.ts'
import { play } from './play.ts'
import type { useEveryPage } from './use-every-page.ts'
import { hatsOf, mainOf, type Hat } from './whose.ts'

const useT = words(
  { title: 'A walk through {it}', line: 'On each page: what it is for, what you do there, and what your team does.', lineTeam: 'On each page: what it is for and what you do there.', mine: 'For you', main: 'The {n} pages that matter most', mainLine: 'About {m} minutes. Begin here.', every: 'All {n} pages', everyLine: 'One after another, as slowly as you like.', walk: 'Walk through it', play: 'Play it for me', team: 'As your team sees it', teamLine: 'Pick a job. You see only the pages it opens, as they do.', pages: '{n} pages', nobody: 'Nobody has this job yet', done: 'seen', send: 'Copy the link for {it}', sent: 'The link for {it} is copied. Send it to whoever has this job.', close: 'Look round by myself' },
  { title: 'Đi một vòng {it}', line: 'Trên mỗi trang: trang này để làm gì, bạn làm gì ở đó và nhân viên làm gì.', lineTeam: 'Trên mỗi trang: trang này để làm gì và bạn làm gì ở đó.', mine: 'Dành cho bạn', main: '{n} trang quan trọng nhất', mainLine: 'Khoảng {m} phút. Nên bắt đầu từ đây.', every: 'Cả {n} trang', everyLine: 'Lần lượt từng trang, nhanh chậm tùy bạn.', walk: 'Tự đi xem', play: 'Tự chạy cho tôi xem', team: 'Như nhân viên của bạn thấy', teamLine: 'Chọn một công việc. Bạn chỉ thấy những trang công việc đó mở, đúng như họ thấy.', pages: '{n} trang', nobody: 'Chưa ai làm việc này', done: 'đã xem', send: 'Chép đường dẫn cho {it}', sent: 'Đã chép đường dẫn cho {it}. Hãy gửi cho người làm việc này.', close: 'Tôi tự xem' },
)
/** What was gone through since the page was opened, for a tick beside it. */
const been = new Set<string>()
export const wasThrough = (part: string) => { been.add(part) }

/** The link for one job, to send to whoever has it. */
function Send({ job, link }: { job: string; link: string }) {
  const t = useT(), { toast } = useToast(), [did, tell] = useState(false)
  useEffect(() => { if (!did) return; const timer = setTimeout(() => tell(false), 1600); return () => clearTimeout(timer) }, [did])
  // A browser that keeps its clipboard shut shows the link itself.
  const copy = () => navigator.clipboard.writeText(link).then(() => { tell(true); toast({ title: t.sent.replace('{it}', job) }) }, () => toast({ title: link }))
  return <button type="button" className="ws-every-send" aria-label={t.send.replace('{it}', job)} title={t.send.replace('{it}', job)} onClick={() => void copy()}>{did ? <Check aria-hidden="true" /> : <Link aria-hidden="true" />}</button>
}

export function Greet({ open, it, round }: { open: boolean; it: ReturnType<typeof useEveryPage>; round: Round }) {
  const t = useT(), box = useBox(), house = useHouse(), me = useMe(), as = useAs(), modules = use(ModulesContext), seeAs = useSeeAs(), owner = me.access === 'owner' && !as
  const ids = it.all, main = mainOf(ids, house.front), hats = owner ? hatsOf(box, modules, round).filter((one) => one.pages > 3) : [], minutes = Math.max(2, Math.round(main.length * .33))
  const begin = (only: string[] | undefined, runs: boolean, part: string) => { turnRound({ greet: false, only, part }); it.first(only); play(runs) }
  const wear = (hat: Hat) => { turnRound({ greet: false, only: undefined, part: hat.role.id, turns: true }); play(false); void seeAs(hat.as).finally(() => turnRound({ turns: undefined })) }
  const tick = (part: string) => (been.has(part) ? <Check role="img" aria-label={t.done} /> : null)
  return <Dialog open={open} onOpenChange={(next) => { if (!next) turnRound({ greet: false }) }}><DialogContent className="ws-every-greet" showCloseButton={false}>
    <header><Ground cover={house.ground} deep greeting={!house.groundChosen || isWorld(house.ground)} hour />
      {house.logo ? <LogoMark of={house.logo} on="night" name={house.name} size={34} /> : <Glyph icon={house.mark} size={26} />}
      <DialogTitle>{t.title.replace('{it}', house.name)}</DialogTitle><p>{owner ? t.line : t.lineTeam}</p>{round.note ? <small>{round.note}</small> : null}</header>
    <section aria-label={t.mine}>{owner && hats.length ? <h3>{t.mine}</h3> : null}<div className="ws-every-parts">
      {([['main', main.length, t.main, t.mainLine.replace('{m}', String(minutes)), main], ['every', ids.length, t.every, t.everyLine, undefined]] as const).map(([part, n, name, line, only]) => (part === 'every' && ids.length <= main.length ? null : <div key={part} data-first={part === 'main' || undefined}>
        <b>{name.replace('{n}', String(n))}{tick(part)}</b><p>{line}</p>
        <footer><Button size="lg" variant={part === 'main' ? 'default' : 'outline'} onClick={() => begin(only && [...only], false, part)}>{t.walk}<ArrowRight aria-hidden="true" /></Button><Button size="lg" variant="ghost" onClick={() => begin(only && [...only], true, part)}><Play aria-hidden="true" />{t.play}</Button></footer>
      </div>))}
    </div></section>
    {hats.length ? <section aria-label={t.team}><h3>{t.team}</h3><p>{t.teamLine}</p><ul className="ws-every-hats">{hats.map((hat) => { const { role, people, pages } = hat; return <li key={role.id} data-job={role.id}><button type="button" onClick={() => wear(hat)}><i><Glyph icon={role.icon} size={20} /></i><span><b>{role.name}</b><small>{t.pages.replace('{n}', String(pages))}</small></span>{people.length ? <Faces ids={people.map((one) => one.id)} size={24} most={3} /> : null}{tick(role.id)}</button>{round.link ? <Send job={role.name} link={round.link(role.id)} /> : null}</li> })}</ul></section> : null}
    <button type="button" className="ws-every-self" onClick={() => { turnRound({ greet: false }); it.end() }}>{t.close}</button>
  </DialogContent></Dialog>
}
