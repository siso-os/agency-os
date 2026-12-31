// origin: siso build. Every page of the round at one glance, as a map: the picture of each, a tick on those already seen, and a press goes there.
import { Check, Languages, Play, X } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { to, words } from '../base/words.ts'
import { turnRound, type Round } from './ask.ts'
import { play } from './play.ts'
import type { useEveryPage } from './use-every-page.ts'

const useT = words({ title: 'Where do you want to go?', end: 'End the walk', seen: 'seen', been: '{n} of {of} seen', whose: 'Start again', runs: 'Play from here', close: 'Close' }, { title: 'Bạn muốn đến trang nào?', end: 'Dừng ở đây', seen: 'đã xem', been: 'Đã xem {n} trên {of}', whose: 'Bắt đầu lại', runs: 'Tự chạy từ đây', close: 'Đóng' })

export function PageMap({ open, onClose, it, round }: { open: boolean; onClose: () => void; it: ReturnType<typeof useEveryPage>; round: Round }) {
  const t = useT(), { stop, chapters, seen } = it, all = chapters.flatMap((one) => one.stops), had = all.filter((one) => seen.has(one.id)).length
  if (!stop) return null
  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}><DialogContent className="ws-every-map" showCloseButton={false}>
    <header><div><DialogTitle>{t.title}</DialogTitle><p>{t.been.replace('{n}', String(had)).replace('{of}', String(all.length))}</p><i aria-hidden="true"><b style={{ inlineSize: `${(had / Math.max(1, all.length)) * 100}%` }} /></i></div><button type="button" className="ws-icon-button" aria-label={t.close} title={t.close} onClick={onClose}><X aria-hidden="true" /></button></header>
    <div className="ws-every-chapters">{chapters.map((one) => <section key={one.name}><h3>{one.name}</h3><ul>{one.stops.map(({ id, label, line, module }) => <li key={id}><a href={to(id, ...(round.start?.[id] ?? []))} title={line} aria-current={id === stop.id ? 'page' : undefined} onClick={onClose}>
      <PagePicture id={id} icon={module.icon} size={44} /><b>{label}</b>{seen.has(id) ? <Check role="img" aria-label={t.seen} /> : null}</a></li>)}</ul></section>)}</div>
    <footer><Button onClick={() => { onClose(); play(true) }}><Play aria-hidden="true" />{t.runs}</Button><Button variant="outline" onClick={() => { onClose(); turnRound({ greet: true }) }}>{t.whose}</Button>
      {round.other ? <Button variant="outline" onClick={() => { location.href = round.other!.href() }}><Languages aria-hidden="true" /><span lang={round.other.lang}>{round.other.label}</span></Button> : null}<Button variant="ghost" onClick={() => { onClose(); it.end() }}>{t.end}</Button></footer>
  </DialogContent></Dialog>
}
