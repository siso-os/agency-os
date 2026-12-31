// origin: siso build. How safety works, on one page: whether it looks, who comes, who keeps the lists, what it sees, and as plainly what it does not.
import { ArrowUp, Check, Minus, Plus, X } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type House } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { isOwner, works } from '../base/line.ts'
import { HelpButton } from './help.tsx'
import { leadsOf } from './who.ts'
import { put, useT } from './words.ts'

type Set = NonNullable<House['guard']>
export function SetUp() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), people = usePeople(), may = isOwner(me), leads = leadsOf(box), had: Set = house.guard ?? { on: false, leads: [] }, keeper = people.get(had.keeper ?? ''), could = useAll('person').filter(works)
  const set = (part: Partial<Set>) => { if (may) box.patch('house', 'house', { guard: { ...had, ...part } }) }, order = (ids: string[]) => set({ leads: ids }), ids = leads.map((one) => one.id), items = (not: string[]) => could.filter((one) => !not.includes(one.id)).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))
  // Whoever can read somebody's list is never a secret to them.
  const keep = (id: string | undefined) => box.together(() => { set({ keeper: id }); if (id) for (const one of could) if (one.id !== me.id && one.id !== id) box.put('notice', { id: newId(), to: one.id, by: me.id, at: Date.now(), words: put(t.keepsNow, { name: people.get(id)?.name ?? '' }), on: { of: 'settings', id: 'care' } }) })
  return (
    <div className="ca-cols">
      <div className="ca-main">
        <label className="ca-switch"><span><b>{t.on}</b><small>{t.onLine}</small></span><Switch label={t.on} checked={had.on} disabled={!may} onCheckedChange={(on) => set({ on })} /></label>
        <section><h3>{t.leads}</h3><p className="ca-small">{t.leadsLine}</p>
          <ol className="ca-rows">{leads.map((one, n) => <li key={one.id}><span className="ca-lead"><i>{n + 1}</i><Who person={one} size={40} /><span><b>{one.name}</b><small data-late={one.phone ? undefined : ''}>{one.phone ?? t.noPhone}</small></span></span>{may ? <>{n ? <button type="button" className="ws-tool" aria-label={put(t.up, { name: called(one) })} title={put(t.up, { name: called(one) })} onClick={() => order([...ids.slice(0, n - 1), one.id, ids[n - 1]!, ...ids.slice(n + 1)])}><ArrowUp aria-hidden="true" /></button> : null}{leads.length > 1 ? <button type="button" className="ws-tool" aria-label={put(t.off, { name: called(one) })} title={put(t.off, { name: called(one) })} onClick={() => order(ids.filter((id) => id !== one.id))}><X aria-hidden="true" /></button> : null}</> : null}</li>)}</ol>
          {may ? <Pop label={t.addLead} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.addLead}</button>}>{(close) => <PickList label={t.addLead} items={items(ids)} onPick={(id) => { order([...ids, id]); close() }} />}</Pop> : null}</section>
        <section><h3>{t.keeper}</h3><p className="ca-small">{t.keeperLine}</p>
          <Pop label={t.keeper} trigger={<button type="button" className="ca-who" disabled={!may}>{keeper ? <Who person={keeper} size={28} /> : null}{keeper?.name ?? t.noKeeper}</button>}>{(close) => <PickList label={t.keeper} chosen={keeper ? [keeper.id] : []} items={[...items([]), { id: '', label: t.noKeeper }]} onPick={(id) => { if (id !== (keeper?.id ?? '')) keep(id || undefined); close() }} />}</Pop></section>
        {may ? null : <p className="ca-small">{t.owner}</p>}
      </div>
      <aside className="ca-side">
        <section><h3>{t.sees}</h3><ul className="ca-notes">{[t.see1, t.see2, t.see3, t.see4].map((one) => <li key={one}><Check aria-hidden="true" />{one}</li>)}</ul></section>
        <section><h3>{t.not}</h3><ul className="ca-notes" data-not="">{[t.not1, t.not2, t.not3, t.not4].map((one) => <li key={one}><Minus aria-hidden="true" />{one}</li>)}</ul></section>
        <section><h3>{t.practise}</h3><HelpButton wide drill /></section>
      </aside>
    </div>
  )
}
