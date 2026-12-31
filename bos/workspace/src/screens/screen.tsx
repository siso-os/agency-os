// origin: siso build. One screen: its picture and name, its buttons, and the parts. It fills a wall or a tablet by the till as well.
import { Suspense } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis, EyeOff, Image, Maximize2, Pencil, PanelTop, Trash2, UsersRound, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useMe, useOne, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Screen } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Faces, Ground, PickGround, groundSide } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { DoLink } from '../base/do.tsx'
import { clock, go, to } from '../base/words.ts'
import { useAwake } from '../numbers/hooks.ts'
import { dropScreen } from './make.ts'
import { Presses, Stage } from './stage.tsx'
import { mayChange, maySee } from './who.ts'
import { useT } from './words.ts'

export function ScreenPage({ id, wall, look }: { id: string; wall?: boolean; /** It is only looked at: it is not anybody's yet. */ look?: boolean }) {
  const t = useT(), me = useMe(), screen = useOne('screen', id)
  if (!screen || !maySee(screen, me)) return <NotHere title={t.gone} back={['screens']} backLabel={t.back} />
  return wall ? createPortal(<Wall screen={screen} />, document.body) : <Page screen={screen} look={look} />
}
function Page({ screen, look }: { screen: Screen; look?: boolean }) {
  const t = useT(), me = useMe(), may = !look && mayChange(screen, me)
  return (
    <div className="ws-scr ws-rise">
      <header className="ws-scr-top" data-side={groundSide(screen.ground)}><Ground cover={screen.ground} deep />
        <div><h1>{screen.name || t.untitled}</h1>
          <nav>{screen.who?.length ? <Faces ids={screen.who} size={28} most={4} /> : null}{look ? null : <button type="button" className="ws-scr-tool" aria-label={t.wall} title={t.wall} onClick={() => { void document.documentElement.requestFullscreen?.().catch(() => undefined); go('screens', screen.id, 'wall') }}><Maximize2 aria-hidden="true" /></button>}{may ? <More screen={screen} /> : null}{may ? <DoLink data-square="" icon={<Pencil aria-hidden="true" />} label={t.change} href={to('screens', screen.id, 'change')} /> : null}</nav>
          {screen.draft && may ? <Shut screen={screen} /> : null}
          <Presses id={screen.id} /></div>
      </header>
      <Suspense fallback={null}><Stage id={screen.id} may={may} /></Suspense>
    </div>
  )
}
/** An agent made it. It is looked at first, and opened to the others with one press. */
function Shut({ screen }: { screen: Screen }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  return <span className="ws-scr-shut"><EyeOff aria-hidden="true" /><b>{t.shut}</b><button type="button" className="ws-do" onClick={() => { box.patch('screen', screen.id, { draft: undefined }); toast({ type: 'success', title: t.opened, action: { label: t.undo, onClick: () => box.undo() } }) }}>{screen.who?.length ? t.open1 : t.openAll}</button></span>
}
function Wall({ screen }: { screen: Screen }) {
  const t = useT(), now = useNow(15_000), leave = () => { if (document.fullscreenElement) void document.exitFullscreen(); go('screens', screen.id) }; useAwake()
  return (
    <div className="ws ws-scr" data-wall="" role="region" aria-label={screen.name} onKeyDown={(event) => { if (event.key === 'Escape') leave() }}>
      <header className="ws-scr-top" data-side={groundSide(screen.ground)}><Ground cover={screen.ground} deep />
        <div><h1>{screen.name || t.untitled}</h1><nav><time>{clock(now)}</time><button type="button" className="ws-scr-tool" aria-label={t.leave} title={t.leave} onClick={leave}><X aria-hidden="true" /></button></nav><Presses id={screen.id} /></div>
      </header>
      <Suspense fallback={null}><Stage id={screen.id} fits /></Suspense>
    </div>
  )
}
function More({ screen }: { screen: Screen }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = [...usePeople().values()].filter((one) => !one.agent && !one.left && one.access !== 'guest'); useAll('person')
  const who = new Set(screen.who ?? []), set = (part: Partial<Screen>) => box.patch('screen', screen.id, part), flip = (id: string) => { const next = new Set(who); if (!next.delete(id)) next.add(id); set({ who: next.size ? [...next] : undefined }) }
  return (
    <Pop label={t.more} align="end" className="ws-scr-more" trigger={<button type="button" className="ws-scr-tool" aria-label={t.more} title={t.more}><Ellipsis aria-hidden="true" /></button>}>
      {(close) => <>
        <label><span>{t.name}</span><input className="ws-box" defaultValue={screen.name} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== screen.name) set({ name }) }} /></label>
        <button type="button" role="switch" aria-checked={!!screen.top} onClick={() => set({ top: !screen.top || undefined })}><PanelTop aria-hidden="true" /><span>{t.top}</span><i aria-hidden="true" /></button>
        <details><summary><UsersRound aria-hidden="true" /><span>{t.who}</span><small>{who.size ? people.filter((one) => who.has(one.id)).map((one) => called(one)).join(', ') : t.all}</small></summary><ul>{people.map((one) => <li key={one.id}><button type="button" role="checkbox" aria-checked={who.has(one.id)} onClick={() => flip(one.id)}><Faces ids={[one.id]} size={24} most={1} /><span>{one.name}</span></button></li>)}</ul></details>
        <details><summary><Image aria-hidden="true" /><span>{t.ground}</span></summary><PickGround value={screen.ground} onPick={(ground) => set({ ground })} /></details>
        <button type="button" data-danger="" onClick={() => { close(); go('screens'); dropScreen(box, screen); toast({ type: 'info', title: `${t.thrown}: ${screen.name}`, action: { label: t.undo, onClick: () => { box.undo(); go('screens', screen.id) } } }) }}><Trash2 aria-hidden="true" /><span>{t.away}</span></button>
      </>}
    </Pop>
  )
}
