// origin: siso build. How the shop looks: chosen from the same looks as the workspace, or simply the same as inside.
import { Moon, Sun } from 'lucide-react'
import { LOOKS } from '@siso-blocks/bos'
import { CARDS } from '../shop/settings.ts'
import type { Tab } from './desk.tsx'
import { OwnLook, ownOf, Past, Which } from './own.tsx'
import { Choose, Flip, Part } from './parts.tsx'

export function Look(tab: Tab) {
  const { site, set, setSite, house, t, onSee } = tab, shop = site.shop ?? {}
  if (ownOf(shop)) return <><OwnLook {...tab} /><Past {...tab} /></>
  return <>
    <Which {...tab} />
    <Part title={t.colours}>
      <div className="ws-out-looks">{LOOKS.map((look) => <button key={look} type="button" data-look={look} aria-label={look} title={look} aria-pressed={(site.look ?? house.look) === look} onClick={() => setSite({ look: look === house.look ? undefined : look })}><i /></button>)}</div>
      <Choose hide label={`${t.light}, ${t.dark}`} value={site.mode ?? 'light'} all={[{ id: 'light', label: t.light, icon: <Sun aria-hidden="true" /> }, { id: 'dark', label: t.dark, icon: <Moon aria-hidden="true" /> }]} onPick={(mode) => setSite({ mode: mode === 'light' ? undefined : mode })} />
      <Choose label={t.bar} value={shop.bar ?? 'brand'} all={[{ id: 'brand', label: t.brand }, { id: 'ink', label: t.ink }, { id: 'plain', label: t.plain }]} onPick={(bar) => set({ bar })} />
    </Part>
    <Part title={t.card}>
      <Choose hide label={t.card} value={shop.card ?? 'framed'} all={CARDS.map((id) => ({ id, label: t[id] }))} onPick={(card) => { set({ card }); onSee('collections/all') }} />
      <Choose label={t.across} value={shop.across} all={[{ id: undefined, label: t.usual }, ...([3, 4, 5, 6] as const).map((id) => ({ id, label: String(id) }))]} onPick={(across) => { set({ across }); onSee('collections/all') }} />
      <Flip label={t.counts} on={!!shop.counts} onChange={(on) => set({ counts: on || undefined })} />
    </Part>
    <Past {...tab} />
  </>
}
