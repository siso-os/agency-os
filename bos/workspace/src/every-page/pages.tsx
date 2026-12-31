// origin: siso build. How to use the page of the round that is open, and every page there is, to go straight to one.
import { Check, Languages, X } from 'lucide-react'
import { Sheet } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { to, words } from '../base/words.ts'
import type { Round } from './ask.ts'
import { useGuide } from './guides.ts'
import type { useEveryPage } from './use-every-page.ts'

const useT = words({ all: 'All pages', end: 'Stop here', seen: 'seen', steps: 'How to use this page' }, { all: 'Tất cả các trang', end: 'Dừng ở đây', seen: 'đã xem', steps: 'Cách dùng trang này' })

export function Pages({ open, onClose, it, round }: { open: boolean; onClose: () => void; it: ReturnType<typeof useEveryPage>; round: Round }) {
  const t = useT(), { stop, chapters, seen, lang } = it, guide = useGuide(stop?.id ?? '', lang, open)
  if (!stop) return null
  return <Sheet open={open} onClose={onClose} title={stop.label} description={stop.line} size="narrow">{open ? <div className="ws-every-all">
    {guide ? <ol className="ws-every-steps" aria-label={t.steps}>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol> : null}
    <footer>{round.other ? <Button variant="outline" onClick={() => { location.href = round.other!.href() }}><Languages aria-hidden="true" /><span lang={round.other.lang}>{round.other.label}</span></Button> : null}<Button variant="ghost" onClick={() => { onClose(); it.end() }}><X aria-hidden="true" />{t.end}</Button></footer>
    <h3>{t.all}</h3>
    {chapters.map((one) => <section key={one.name}><h4>{one.name}</h4><ul>{one.stops.map(({ id, label, line, module }) => <li key={id}><a href={to(id, ...(round.start?.[id] ?? []))} aria-current={id === stop.id ? 'page' : undefined} onClick={onClose}>
      <PagePicture id={id} icon={module.icon} size={28} /><span><b>{label}</b><small>{line}</small></span>{seen.has(id) ? <Check role="img" aria-label={t.seen} /> : null}</a></li>)}</ul></section>)}
  </div> : null}</Sheet>
}
