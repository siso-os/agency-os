// origin: siso build. Where a business begins from its website: type the address, and beside it stands the business in its name, its logo,
// its colours and its picture, piece by piece as they are found. Any of it can be changed. One press and it is yours; one takes it back.
import { useMemo, useState, type MouseEvent } from 'react'
import { LogoMark, isWord, usePageMode, worn, type Logo } from '@siso-blocks/bos'
import { ArrowRight, ChevronDown, Plus } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { BoxContext, useAll, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { newId } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, turnTo, words } from '../base/words.ts'
import { READY } from '../ready/list.ts'
import { OwnColour } from '../settings/own-colour.tsx'
import { pour, spot } from '../settings/pour.ts'
import Scene from '../settings/scene.tsx'
import { takeLogo } from '../settings/take-logo.ts'
import { AskWebsite, readThere } from './ask.tsx'
import { SAMPLES } from './samples.ts'
import { tradeOf } from './trade.ts'
import type { Worn } from './try-on.ts'
import { useReading, useTrying } from './use-website.ts'
import './website.css'

const useT = words(
  { ask: 'Start from your website', none: 'No website? Take one that stands ready', still: 'Nothing on your website changes.', try: 'Or look at one of ours', alone: 'Another website can only be read once this runs on a server of yours. Here, take one of ours.', name: 'Name', line: 'What you do, in a line', logo: 'Logo', upload: 'Another logo', bad: 'There is no logo in that file. Try a PNG, an SVG or a photo of it.', colour: 'Colour', photo: 'Picture', drawn: 'A drawing', as: 'Set up as', what: 'What do you do?', only: 'Only the look', rows: 'With the examples', keep: 'Make it mine', in: 'It is yours now', undo: 'Take it back', seen: 'Your business in its own look' },
  { ask: 'Bắt đầu từ trang web của bạn', none: 'Chưa có trang web? Chọn một mẫu có sẵn', still: 'Trang web của bạn vẫn giữ nguyên.', try: 'Hoặc xem một trang của chúng tôi', alone: 'Chỉ đọc được trang web khác khi hệ thống chạy trên máy chủ của bạn. Ở đây, hãy chọn một trang của chúng tôi.', name: 'Tên', line: 'Công việc của bạn (một câu)', logo: 'Logo', upload: 'Logo khác', bad: 'Không thấy logo trong tệp này. Hãy thử PNG, SVG hoặc một tấm ảnh chụp.', colour: 'Màu', photo: 'Ảnh', drawn: 'Hình vẽ', as: 'Thiết lập như', what: 'Bạn kinh doanh gì?', only: 'Chỉ lấy giao diện', rows: 'Kèm ví dụ', keep: 'Dùng luôn', in: 'Đã là của bạn', undo: 'Hoàn tác', seen: 'Doanh nghiệp của bạn trong giao diện riêng' },
)
/** Grey, until its colour is known. */
const BARE = '#8b8f96'
export default function Website({ address }: { address?: string }) {
  const box = useBox(), t = useT(), house = useHouse(), dark = usePageMode() === 'dark', { toast } = useToast(), vi = house.lang === 'vi'
  const [turn, setTurn] = useState(0), [mine, setMine] = useState<Worn>({}), [added, setAdded] = useState<Logo | null>(null), [trade, setTrade] = useState<string | null>(), [rows, setRows] = useState(true)
  const middle = () => { const at = document.querySelector('.ws-web-scene')?.getBoundingClientRect(); return at ? { x: at.left + at.width / 2, y: at.top + at.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 } }
  const { found, done, wrong } = useReading(address, turn, t.alone, (change, dressed) => { if (dressed) pour(middle(), change); else change() })
  // A business with something in it already keeps that: only its look comes from the website.
  const tables = useAll('table'), kept = useAll('row'), fresh = tables.length < 2 && !kept.length, guess = useMemo(() => (found && fresh ? tradeOf(found.words)?.id : undefined), [found?.words, fresh]), as = trade === undefined ? guess : trade ?? undefined
  // As many as stand in one row: a long one takes the room of two.
  let room = 5
  const logos = [...(added ? [added] : []), ...(found?.logos.map((one) => one.logo) ?? [])].filter((one) => { const takes = isWord(one) ? 2 : 1; if (takes > room) return false; room -= takes; return true })
  const wears: Worn = { name: found?.name || undefined, line: found?.line, logo: logos[0], look: found?.colours[0] ?? (found && done ? undefined : BARE), letters: found?.letters, ground: found?.photos[0], currency: found?.currency, ...mine }, on = !!address && !wrong
  const copy = useTrying(found ? as : undefined, rows, found ? wears : { look: BARE, ground: 'drawn:contour' }, { phone: found?.phone, email: found?.email, place: found?.place }), look = wears.look ?? house.look, dress = found?.colours[0] ? worn(look, wears.letters, wears) : worn(house.look, house.letters, house), set = (part: Worn) => { setMine((had) => ({ ...had, ...part })) }
  const read = (said: string) => { setMine({}); setAdded(null); setTrade(undefined); if (said === address) setTurn((n) => n + 1); else readThere(said) }
  const take = async (file: File | undefined) => { const got = file && await takeLogo(file).catch(() => null); if (!file) return; if (!got) return void toast({ type: 'error', title: t.bad }); pour(middle(), () => { setAdded(got.logo); set({ logo: got.logo, ...(got.colours[0] ? { look: got.colours[0] } : {}) }) }) }
  const keep = (event: MouseEvent<HTMLButtonElement>) => {
    if (!copy) return
    let laid: ReturnType<typeof box.take> = []; const name = wears.name ?? house.name
    pour(spot(event), () => { laid = box.take(copy.step().map((one) => ({ ...one, id: newId() }))) }, () => turnTo('home'))
    toast({ type: 'success', title: `${name}: ${t.in}`, action: { label: t.undo, onClick: () => { box.takeBack(laid); go('begin', 'website', address) } } })
  }
  const ready = READY.find((one) => one.id === as)
  return (
    <div className="ws-sheet ws-web" data-at={on ? 'read' : 'ask'} {...dress}>
      <div className="ws-web-side">
        {on ? null : <h1>{t.ask}</h1>}
        <AskWebsite address={address} reads={on && !done} onRead={read} focus={!address} />
        {on ? (
          <div className="ws-web-found" aria-busy={!done}>
            <div className="ws-web-name">{found ? <><textarea rows={1} value={wears.name ?? ''} onChange={(event) => set({ name: event.target.value.replace(/\n/g, ' ') })} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} aria-label={t.name} placeholder={t.name} autoComplete="organization" /><textarea rows={2} value={wears.line ?? ''} onChange={(event) => set({ line: event.target.value })} aria-label={t.line} placeholder={t.line} /></> : <><i /><i /></>}</div>
            <div role="group" aria-label={t.logo} className="ws-web-logos">{logos.length ? logos.map((one) => <button key={one.url.slice(-80)} type="button" aria-label={t.logo} data-word={isWord(one) || undefined} aria-pressed={wears.logo === one} onClick={(event) => { const lead = one.colours?.[0]; pour(spot(event), () => { set({ logo: one, ...(lead ? { look: lead } : {}) }) }) }}><LogoMark of={one} name="" size={isWord(one) ? Math.min(30, 98 / one.wide) : Math.min(40, 42 / one.wide)} /></button>) : done ? null : <><i /><i /><i /></>}
              {done || logos.length ? <label title={t.upload}><Plus aria-hidden="true" /><input type="file" accept="image/*,.svg" className="sr-only" aria-label={t.upload} onChange={(event) => { void take(event.target.files?.[0]); event.target.value = '' }} /></label> : null}</div>
            <div role="group" aria-label={t.colour} className="ws-web-colours">{found?.colours.length || done ? <OwnColour look={look} found={found?.colours ?? []} onTry={(hex) => set({ look: hex })} onPick={(hex, event) => { if (event) pour(spot(event), () => set({ look: hex })); else set({ look: hex }) }} /> : <><i /><i /><i /><i /></>}</div>
            {done && !found?.photos.length ? null : <div role="group" aria-label={t.photo} className="ws-web-photos">{found?.photos.length ? <>{found.photos.map((one) => <button key={one.slice(-60)} type="button" aria-label={t.photo} aria-pressed={wears.ground === one} onClick={() => set({ ground: one })}><img src={one} alt="" draggable={false} /></button>)}{found.photos.length < 4 ? <button type="button" aria-label={t.drawn} title={t.drawn} data-drawn="" aria-pressed={wears.ground === 'drawn:contour'} onClick={() => set({ ground: 'drawn:contour' })} /> : null}</> : <><i /><i /><i /><i /></>}</div>}
            {fresh && found ? <div className="ws-web-as">
              <Pop label={t.what} trigger={<button type="button"><Glyph icon={ready?.icon} or="Store" size={20} tile /><span><small>{ready ? t.as : t.what}</small><b>{ready ? ready.trade[vi ? 1 : 0] : t.only}</b></span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.what} items={[{ id: '', label: t.only, mark: <Glyph icon="Palette" size={16} /> }, ...READY.map((one) => ({ id: one.id, label: one.trade[vi ? 1 : 0], line: one.line[vi ? 1 : 0], mark: <Glyph icon={one.icon} size={16} /> }))]} chosen={[as ?? '']} onPick={(id) => { setTrade(id || null); close() }} />}</Pop>
              {ready ? <Switch label={t.rows} checked={rows} onCheckedChange={setRows} /> : null}</div> : null}
            <Button className="ws-web-keep" disabled={!found || !copy} onClick={keep}>{t.keep}<ArrowRight aria-hidden="true" /></Button>
          </div>
        ) : <>
          {wrong ? <p className="ws-web-wrong" role="alert">{wrong}</p> : <p className="ws-web-still">{t.still}</p>}
          {box.source.invite ? <a className="ws-quiet" href={to('begin')}>{t.none}<ArrowRight aria-hidden="true" /></a> : <div className="ws-web-ours" role="group" aria-label={t.try}>{SAMPLES.map((one) => <button key={one.host} type="button" onClick={() => read(one.host)}><img src={`data:image/svg+xml,${encodeURIComponent(one.logo)}`} alt="" />{one.name}</button>)}</div>}
        </>}
      </div>
      <figure className="ws-web-scene" aria-label={t.seen} data-bare={!found?.colours.length && !(found && done) || undefined} data-reads={(on && !found) || undefined}>{copy ? <BoxContext value={copy.on}><Scene look={look} dark={dark} /></BoxContext> : null}</figure>
    </div>
  )
}
