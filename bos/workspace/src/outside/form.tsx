// origin: siso build. A table's form at an address of its own: what it asks, what has to be answered, what is asked only after a certain answer.
import { useMemo } from 'react'
import { ChevronLeft, ImagePlus } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import type { Site } from '../base/model.ts'
import { PickGround } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { drawing, DRAWINGS } from './art.ts'
import { Typed } from './front.tsx'
import { form as draw, formOf, needs } from './pages.ts'
import { change, draftOf } from './sites.ts'
import { Line, OnOff, Ways } from './ways.tsx'
import { Small } from './window.tsx'

const useT = words(
  { back: 'Outside', name: 'Its name', line: 'A line under it', whole: 'All on one page', one: 'One at a time', way: 'It asks', thanks: 'In the end', usual: 'Thank you. We have it.', asks: 'Questions', need: 'Needed', always: 'Always', only: 'Only when', picture: 'Picture', drawn: 'Drawn', table: 'Change the questions' },
  { back: 'Trang khách', name: 'Tên', line: 'Dòng bên dưới', whole: 'Tất cả trên một trang', one: 'Từng câu một', way: 'Cách hỏi', thanks: 'Lời cuối', usual: 'Cảm ơn bạn. Chúng tôi đã nhận được.', asks: 'Câu hỏi', need: 'Bắt buộc', always: 'Luôn hỏi', only: 'Chỉ khi', picture: 'Ảnh', drawn: 'Hình vẽ', table: 'Đổi câu hỏi' },
)
export function FormSite({ id }: { id: string }) {
  const t = useT(), box = useBox(), kept = useAll('site').find((one) => one.id === id), tables = useAll('table'), draft = useMemo(() => { for (const table of tables) for (const view of table.views) if (view.kind === 'form' && id === `form-${table.id}-${view.id}`) return draftOf(box, 'form', { id, table: table.id, view: view.id }) }, [box, id, tables]), site = kept ?? draft, found = site && formOf({ box }, site)
  if (!site || !found) return null
  const set = (part: Partial<Site>) => change(box, site, part), { table, view, fields } = found, choices = fields.filter((one) => one.type === 'choice' || one.type === 'choices')
  return (
    <div className="ws-sheet ws-out">
      <div className="ws-out-with"><div>
        <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><h1>{site.title || view.name}</h1><OnOff name={site.title || view.name} on={site.on} onChange={(on) => set({ on })} />{site.on ? <Ways to={site.key} name={site.title || view.name} say={site.title || view.name} /> : null}</header>
        <div className="ws-out-form">
          <Line label={t.name}><Typed label={t.name} value={site.title ?? view.name} onKeep={(title) => set({ title })} /></Line>
          <Line label={t.line}><Typed label={t.line} value={site.line ?? view.intro} onKeep={(line) => set({ line })} /></Line>
          <Line label={t.way}><div className="ws-out-chips"><button type="button" aria-pressed={!site.whole} onClick={() => set({ whole: false })}>{t.one}</button><button type="button" aria-pressed={!!site.whole} onClick={() => set({ whole: true })}>{t.whole}</button></div></Line>
          <Line label={t.thanks}><Typed label={t.thanks} or={t.usual} value={site.thanks} onKeep={(thanks) => set({ thanks })} /></Line>
          <Line label={t.picture}><Pop label={t.picture} className="ws-out-pop" trigger={<button type="button" className="ws-quiet"><ImagePlus aria-hidden="true" />{t.picture}</button>}><div className="ws-out-drawn" role="group" aria-label={t.drawn}>{DRAWINGS.map((name) => <button key={name} type="button" aria-label={name} aria-pressed={site.cover === `drawn:${name}`} onClick={() => set({ cover: `drawn:${name}` })} dangerouslySetInnerHTML={{ __html: drawing(name) }} />)}</div><PickGround value={site.cover} onPick={(cover) => set({ cover })} /></Pop></Line>
        </div>
        <section className="ws-out-asks"><h2>{t.asks}<a className="ws-quiet" href={to('tables', table.id, view.id)}>{t.table}</a></h2><ol>{fields.map((one, n) => { const when = site.when?.[one.id], on = choices.find((each) => each.id === when?.field), before = choices.filter((each) => fields.indexOf(each) < n), first = n === 0; return <li key={one.id}><b>{one.name}</b>
          {before.length ? <Pop label={t.only} trigger={<button type="button" className="ws-quiet">{on ? `${t.only} ${on.name}: ${on.options?.find((each) => each.id === when!.value)?.label ?? ''}` : t.always}</button>}>{(close) => <PickList label={t.only} items={[{ id: '', label: t.always }, ...before.flatMap((each) => (each.options ?? []).map((option) => ({ id: `${each.id}/${option.id}`, label: option.label, group: each.name })))]} chosen={when ? [`${when.field}/${when.value}`] : ['']} onPick={(said) => { const { [one.id]: _, ...rest } = site.when ?? {}, [field = '', ...value] = said.split('/'); set({ when: field ? { ...rest, [one.id]: { field, value: value.join('/') } } : rest }); close() }} />}</Pop> : <span />}
          <button type="button" className="ws-out-need" aria-pressed={needs(site, fields, one.id)} disabled={first} onClick={() => set({ needs: site.needs?.includes(one.id) ? site.needs.filter((each) => each !== one.id) : [...(site.needs ?? []), one.id] })}>{t.need}</button></li> })}</ol></section>
      </div><aside className="ws-out-beside"><Small wide={390} tall={800} to={site.key} draw={(on) => draw(on, site)} /></aside></div>
    </div>
  )
}
