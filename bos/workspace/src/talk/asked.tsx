// origin: siso build. Two things a message can carry that are pictures of the app itself: a screen as it is now, and what an agent
// wants to do, with the screens it would make and a yes and a no for whoever may say them.
import { worn, usePageMode } from '@siso-blocks/bos'
import { Suspense } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { AgentFace } from '../agents/face.tsx'
import { Bits, Says } from '../agents/deed.tsx'
import { deedMood } from '../agents/jobs.ts'
import { BoxContext, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Deed, Screen } from '../base/model.ts'
import { Tag } from '../base/parts.tsx'
import { to, words } from '../base/words.ts'
import { agree, deedWaits, mayAnswer, refuse } from '../hands/answer.ts'
import { dressedIn, foresee } from '../hands/foresee.ts'
import { useFinishedLogo } from '../settings/finish-logo.ts'
import { putOn } from '../settings/pour.ts'
import { useHas } from '../modules.tsx'
import { WaitsFor } from '../people/who.tsx'
import { Small } from '../screens/glimpse.tsx'
import { called } from './stands.ts'
import { late } from '../base/late.ts'
import './cards.css'

const Scene = late(() => import('../settings/scene.tsx'), 'large')

const useT = words({ yes: 'Yes', no: 'No', all: 'Look at all of it', left: 'Things have changed since. Nothing was done.' }, { yes: 'Đồng ý', no: 'Không', all: 'Xem tất cả', left: 'Đã có thay đổi. Chưa làm gì cả.' })
export function ScreenCard({ screen }: { screen: Screen }) {
  const has = useHas()
  return <article className="ws-carry" data-of="screen"><Small screen={screen} /><div><Glyph icon={screen.icon} size={18} tile /><div>{has('screens') ? <a className="ws-reach" href={to('screens', screen.id)}>{screen.name}</a> : <b>{screen.name}</b>}</div></div></article>
}
export function DeedCard({ deed }: { deed: Deed }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), asks = deed.state === 'asks', on = asks ? foresee(box, deed) : box, screens = deed.changes.flatMap((one) => { const it = one.of === 'screen' && !one.was ? on.one('screen', one.item) : undefined; return it ? [it] : [] }), stand = called(box, { of: 'deed', id: deed.id }, deed.state, lang)
  useFinishedLogo(asks ? on : undefined)
  const dress = dressedIn(deed.changes) && on.one('house', 'house')!, dark = usePageMode() === 'dark'
  return (
    <article className="ws-carry" data-of="deed">
      {dress ? <a className="ws-carry-scene" href={to('agents', deed.id)} aria-label={t.all}><BoxContext value={on}><Suspense><Scene look={dress.look} dark={dark} /></Suspense></BoxContext></a> : null}
      {screens.length ? <BoxContext value={on}><div className="ws-carry-screens" {...worn(on.one('house', 'house')!.look, on.one('house', 'house')!.letters)}>{screens.slice(0, 2).map((one) => <Small key={one.id} screen={one} />)}</div></BoxContext> : null}
      <div><AgentFace person={box.one('person', deed.by)} size={32} state={deedMood(deed.state)} /><div><a href={to('agents', deed.id)}><Says changes={deed.changes} called={deed.called} todo={asks} /></a><small className="ws-ask-bits"><Bits changes={deed.changes} /></small></div>{asks || !stand ? null : <Tag choice={{ id: '', ...stand }} />}</div>
      {asks ? <footer>{mayAnswer(box, box.me, deed) ? <><a className="ws-quiet" href={to('agents', deed.id)}>{t.all}<ArrowRight aria-hidden="true" /></a><i /><Button size="sm" variant="ghost" onClick={() => refuse(box, deed)}><X aria-hidden="true" />{t.no}</Button><Button size="sm" onClick={(event) => putOn(deed, event.currentTarget, () => { if (agree(box, deed) === 'moved') toast({ title: t.left }) })}><Check aria-hidden="true" />{t.yes}</Button></> : <WaitsFor who={deedWaits(box, deed)} />}</footer> : null}
    </article>
  )
}
