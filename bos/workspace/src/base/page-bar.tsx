// origin: a partner's screen, taken over as code and set on the box.
// The top of a page of the products and the stock: its name, the one thing to do, and the rest behind "…". Where the frame has a bar of its own it
// stands in there.
import { useContext, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { MoreMenu, PageHead, usePageBar, type MoreItem } from '@siso-blocks/bos/desk'
import { BarContext } from './bar.ts'
import { Do } from './do.tsx'
import { Head } from './parts.tsx'
import { useCovered } from './use-opened.ts'
import { to } from './words.ts'
import './page-bar.css'

export interface Act { label: string; icon: ReactNode; run: () => void; off?: boolean; /** Why it cannot be pressed, for whoever points at it. */ why?: string }
export function Bar({ title, line, act, more, say, back, children }: { title: string; line?: ReactNode; act?: Act; more?: readonly (MoreItem | false | null | undefined)[]; say: string; /** The page this one belongs to. */ back?: { at: string[]; label: string }; children?: ReactNode }) {
  const bar = usePageBar(), frame = useContext(BarContext), low = !!frame?.low, rest = more?.some(Boolean) ? <MoreMenu items={more} label={say} /> : null, way = back && !frame?.back ? <a data-up="" className="gd-back" href={to(...back.at)}><ChevronLeft aria-hidden="true" />{back.label}</a> : null
  if (useCovered()) return null
  // A phone's bar has room for the one thing to do as well, by its picture.
  if (bar && low) return <>{way}<PageHead title={title} lead={line} actions={children} menu={act || rest ? <>{act ? <Do icon={act.icon} label={act.label} onClick={act.run} disabled={act.off} {...(act.why ? { title: act.why } : {})} /> : null}{rest}</> : null} /></>
  if (bar) return <>{way}<PageHead title={title} lead={line} actions={<>{children}{act ? <Button onClick={act.run} disabled={act.off} title={act.why}>{act.icon}{act.label}</Button> : null}</>} menu={rest} /></>
  return <>{way}<Head title={title} line={line}>{children ? <span className="gd-bar-own">{children}</span> : null}{act ? <Do icon={act.icon} label={act.label} onClick={act.run} disabled={act.off} {...(act.why ? { title: act.why } : {})} /> : null}{rest}</Head></>
}
