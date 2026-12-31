// origin: siso build. The front page, made while looking at it: press any words and write, move a part, choose how it is laid out.
import { useRef, useState } from 'react'
import { ChevronLeft, Eye, ImagePlus, Moon, Palette, Smartphone, Sun, X } from 'lucide-react'
import { LOOKS, worn } from '@siso-blocks/bos'
import { useAll, useBox, usePeople } from '../base/box.ts'
import type { Piece, Site } from '../base/model.ts'
import { PickGround, readPicture } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { drawing, DRAWINGS } from './art.ts'
import { front, mayShow, partsOf, PIECES, PLANS } from './draw.ts'
import { change, siteFor } from './sites.ts'
import { ctxFor } from '../doors/use-window.ts'
import { Line, OnOff, Ways } from './ways.tsx'
import { Small, Window } from './window.tsx'

const useT = words(
  { back: 'Outside', name: 'Front page', plans: 'Layout', picture: 'Picture', colours: 'Colours', reach: 'Reach you', what: 'What it shows', phone: 'Phone', email: 'Email', place: 'Address', narrow: 'As on a phone', about: 'About you', book: 'What can be booked', photos: 'Photos', goods: 'From a table', faces: 'Faces', when: 'Opening hours', where: 'Address and phone', ask: 'Write to you', add: 'Add photos', light: 'Light', dark: 'Dark', same: 'As inside', table: 'Table', none: 'None', poster: 'Poster', split: 'Split', letter: 'Letter', board: 'Price board', today: 'Today', mosaic: 'Mosaic', drawn: 'Drawn', out: 'Take away', hours: 'Change hours' },
  { back: 'Trang khách', name: 'Trang chính', plans: 'Bố cục', picture: 'Ảnh', colours: 'Màu', reach: 'Liên hệ', what: 'Nội dung', phone: 'Điện thoại', email: 'Email', place: 'Địa chỉ', narrow: 'Xem như trên điện thoại', about: 'Giới thiệu', book: 'Dịch vụ đặt lịch', photos: 'Ảnh', goods: 'Lấy từ bảng', faces: 'Gương mặt', when: 'Giờ mở cửa', where: 'Địa chỉ và điện thoại', ask: 'Nhắn cho bạn', add: 'Thêm ảnh', light: 'Sáng', dark: 'Tối', same: 'Như bên trong', table: 'Bảng', none: 'Không', poster: 'Áp phích', split: 'Chia đôi', letter: 'Lá thư', board: 'Bảng giá', today: 'Hôm nay', mosaic: 'Ô ghép', drawn: 'Hình vẽ', out: 'Bỏ đi', hours: 'Đổi giờ' },
)
export function Front() {
  const t = useT(), box = useBox(), people = usePeople(), tables = useAll('table'), held = useRef(new Map<string, Site>()), [narrow, setNarrow] = useState(false)
  useAll('site')
  const site = siteFor(box, 'front', held.current), set = (part: Partial<Site>) => change(box, site, part), parts = partsOf(site), table = tables.find((one) => one.id === site.table)
  const move = (id: Piece, by: number) => { const all = parts.map((one) => ({ ...one })), seen = all.filter((one) => !one.off), at = seen.findIndex((one) => one.id === id), other = seen[at + by]; if (!other) return; const a = all.findIndex((one) => one.id === id), z = all.findIndex((one) => one.id === other.id); [all[a], all[z]] = [all[z]!, all[a]!]; set({ parts: all }) }
  const show = (id: Piece, off: boolean) => set({ parts: parts.map((one) => (one.id === id ? { id, off } : one)) })
  const photos = async (files: FileList | null) => { const all = await Promise.all([...(files ?? [])].filter((one) => one.type.startsWith('image/') && one.size < 8_000_000).slice(0, 5).map((one) => readPicture(one, 1400).catch(() => null))); set({ photos: [...(box.one('site', site.id)?.photos ?? []), ...all.filter((one) => one !== null)].slice(0, 5), parts: parts.map((one) => (one.id === 'photos' ? { id: one.id } : one)) }) }
  return (
    <div className="ws-out-make">
      <header className="ws-out-bar">
        <a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a>
        <OnOff name={t.name} on={site.on} onChange={(on) => set({ on })} />
        <div className="ws-out-tools">
          <Pop label={t.picture} className="ws-out-pop" trigger={<button type="button" className="ws-quiet" title={t.picture} aria-label={t.picture}><ImagePlus aria-hidden="true" /><span>{t.picture}</span></button>}>
            <div className="ws-out-drawn" role="group" aria-label={t.drawn} {...worn(site.look ?? box.one('house', 'house')!.look)}>{DRAWINGS.map((one) => <button key={one} type="button" aria-label={one} aria-pressed={site.cover === `drawn:${one}`} onClick={() => set({ cover: `drawn:${one}` })} dangerouslySetInnerHTML={{ __html: drawing(one) }} />)}</div>
            <PickGround value={site.cover} onPick={(cover) => set({ cover })} />
          </Pop>
          <Pop label={t.colours} className="ws-out-pop" trigger={<button type="button" className="ws-quiet" title={t.colours} aria-label={t.colours}><Palette aria-hidden="true" /><span>{t.colours}</span></button>}>
            <div className="ws-out-looks">{LOOKS.map((look) => <button key={look} type="button" data-look={look} aria-label={look} title={look} aria-pressed={site.look === look} onClick={() => set({ look })}><i /></button>)}</div>
            <div className="ws-two">{([[undefined, t.same, null], ['light', t.light, <Sun key="s" aria-hidden="true" />], ['dark', t.dark, <Moon key="m" aria-hidden="true" />]] as const).map(([mode, label, icon]) => <button key={label} type="button" aria-pressed={site.mode === mode} onClick={() => set({ mode })}>{icon}{label}</button>)}</div>
          </Pop>
          <Pop label={t.what} className="ws-out-pop" trigger={<button type="button" className="ws-quiet" title={t.what} aria-label={t.what}><Eye aria-hidden="true" /><span>{t.what}</span></button>}>
            <ul className="ws-out-parts">{PIECES.map((id) => { const off = !!parts.find((one) => one.id === id)?.off; return <li key={id}><OnOff name={t[id]} on={!off} onChange={(on) => show(id, !on)} /><b>{t[id]}</b>
              {id === 'book' ? <a className="ws-quiet" href={to('outside', 'book')}>→</a> : id === 'when' ? <a className="ws-quiet" href={to('settings', 'inbox')}>{t.hours}</a> : null}
              {id === 'photos' ? <div><label className="ws-quiet"><ImagePlus aria-hidden="true" />{t.add}<input type="file" className="sr-only" accept="image/*" multiple onChange={(event) => { void photos(event.target.files); event.target.value = '' }} /></label><span className="ws-out-shots">{site.photos?.map((one, n) => <button key={n} type="button" aria-label={t.out} onClick={() => set({ photos: site.photos!.filter((_, at) => at !== n) })}><Shot of={one} /><X aria-hidden="true" /></button>)}</span></div> : null}
              {id === 'faces' ? <div className="ws-out-who">{[...people.values()].filter((one) => !one.agent && !one.left && one.access !== 'guest').map((one) => <button key={one.id} type="button" title={one.name} aria-label={one.name} aria-pressed={!!site.faces?.includes(one.id)} onClick={() => set({ faces: site.faces?.includes(one.id) ? site.faces.filter((who) => who !== one.id) : [...(site.faces ?? []), one.id] })}><Who person={one} size={36} /></button>)}</div> : null}
              {id === 'goods' ? <div className="ws-out-chips"><button type="button" aria-pressed={!table} onClick={() => set({ table: undefined, fields: undefined })}>{t.none}</button>{tables.map((one) => <button key={one.id} type="button" aria-pressed={one.id === site.table} onClick={() => set({ table: one.id, fields: one.fields.filter((field) => field.type === 'picture').map((field) => field.id) })}>{one.name}</button>)}</div> : null}
              {id === 'goods' && table ? <div className="ws-out-chips" data-small>{table.fields.slice(1).filter((one) => mayShow(one) && one.type !== 'person').map((one) => <button key={one.id} type="button" aria-pressed={!!site.fields?.includes(one.id)} onClick={() => set({ fields: site.fields?.includes(one.id) ? site.fields.filter((each) => each !== one.id) : [...(site.fields ?? []), one.id] })}>{one.name}</button>)}</div> : null}</li> })}</ul>
            <Line label={t.place}><Typed label={t.place} value={site.place} onKeep={(place) => set({ place })} /></Line><Line label={t.phone}><Typed label={t.phone} value={site.phone} onKeep={(phone) => set({ phone })} /></Line><Line label={t.email}><Typed label={t.email} value={site.email} onKeep={(email) => set({ email })} /></Line>
          </Pop>
          <button type="button" className="ws-quiet" aria-pressed={narrow} title={t.narrow} aria-label={t.narrow} onClick={() => setNarrow(!narrow)}><Smartphone aria-hidden="true" /></button>
        </div>
        {site.on ? <Ways to={site.key} name={t.name} /> : null}
      </header>
      <div className="ws-out-plans" role="radiogroup" aria-label={t.plans}>{PLANS.map((plan) => <button key={plan} type="button" role="radio" aria-checked={(site.plan ?? 'poster') === plan} onClick={() => set({ plan })}><Small wide={1200} tall={760} to={site.key} draw={(on) => front(on, { ...site, plan })} /><span>{t[plan]}</span></button>)}</div>
      <div className="ws-out-sheet" data-narrow={narrow || undefined}><Window to={site.key} draw={(on) => front(on, site)} onEdit={(key, said) => { if (said !== ((site as unknown as Record<string, string | undefined>)[key] ?? '')) set({ [key]: said || undefined }) }} onDo={(what, id) => { if (what === 'off') show(id as Piece, true); else move(id as Piece, what === 'up' ? -1 : 1) }} /></div>
    </div>
  )
}
function Shot({ of }: { of: string }) { const box = useBox(), [, again] = useState(0); return <img src={ctxFor(box, '', { still: true, again: () => again((n) => n + 1) }).pic(of)} alt="" /> }
export function Typed({ value, onKeep, label, long, kind, or }: { value?: string; /** What stands there until something is written. */ or?: string; onKeep: (value: string | undefined) => void; label: string; long?: boolean; kind?: 'decimal' }) {
  const [typed, setTyped] = useState<string | null>(null), keep = () => { if (typed !== null && typed.trim() !== (value ?? '')) onKeep(typed.trim() || undefined); setTyped(null) }, common = { className: 'ws-out-typed', 'aria-label': label, value: typed ?? value ?? '', placeholder: or, onBlur: keep }
  return long ? <textarea {...common} rows={1} onChange={(event) => setTyped(event.target.value)} /> : <input {...common} inputMode={kind} onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
}
