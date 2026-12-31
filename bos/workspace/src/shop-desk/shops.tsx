// origin: siso build. More than one shop from the same back office: which one is open here, another one, and where each stands on the web.
import { useId, useState, type FormEvent } from 'react'
import { Check, ImageUp, X } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { LogoMark } from '@siso-blocks/bos'
import { PickOne, Sheet } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Site } from '../base/model.ts'
import { words } from '../base/words.ts'
import { dayWords, dayKey } from '../fields/values.ts'
import { takeLogo } from '../settings/take-logo.ts'
import { said, type Shopfront } from '../shop/settings.ts'
import { hostSaid, pathOf, shopsOf, webAt } from '../shop/shops.ts'
import { Part, Typed } from './parts.tsx'
import { put } from './say.ts'
import { useAddress } from './use-address.ts'
import { another, calledOf, goShop, shelvesIn } from './which.ts'

export const useShops = words(
  {
    shops: 'Which shop', another: 'Another shop', why: 'It has its own name, looks and address. Goods, stock, orders and customers stay together with this one.', name: 'What it is called', noName: 'Give it a name', sells: 'What it sells', all: 'Everything', some: 'Only these', pick: 'Choose at least one', make: 'Make the shop', made: '{name} is made. It is shut until you open it.',
    web: 'A shop website you have already', webWhy: 'It then stands on the page Shop instead of this one. Your website itself stays as it is.', webAt: 'Its address', webLike: 'https://shop.example.com',
    who: 'Name and mark', mark: 'Its mark', take: 'Choose a picture', noMark: 'This picture cannot be read', without: 'Without a mark', where: 'Its address', house: 'It stands at {at}', own: 'An address of its own', like: 'shop.example.com', bad: 'Write it like shop.example.com', self: 'This is the address you work at', other: '{name} has this address already',
    put: 'Where you bought the address, add this line:', line: 'Type CNAME, name {host}, leads to {to}', then: 'A server of your own has to let {host} in as well.', look: 'Look now', looking: 'Looking', not: '{host} does not lead here yet. It can take up to a day.', here: '{host} leads here since {day}', nobody: 'Links, mails and papers use it. Only the shop answers there: nobody can sign in to work.', gone: 'Take it away', away: '{name} is gone', back: 'Take back', remove: 'Take this shop away',
  },
  {
    shops: 'Cửa hàng nào', another: 'Thêm cửa hàng', why: 'Tên, giao diện và địa chỉ riêng. Hàng, kho, đơn và khách vẫn dùng chung với cửa hàng này.', name: 'Tên cửa hàng', noName: 'Hãy đặt tên', sells: 'Bán những gì', all: 'Tất cả', some: 'Chỉ những kệ này', pick: 'Chọn ít nhất một kệ', make: 'Tạo cửa hàng', made: 'Đã tạo {name}. Cửa hàng đóng cho tới khi bạn mở.',
    web: 'Trang bán hàng bạn đã có', webWhy: 'Trang đó sẽ hiện ở mục Cửa hàng thay cho trang này. Bản thân trang web của bạn không đổi.', webAt: 'Địa chỉ trang', webLike: 'https://shop.example.com',
    who: 'Tên và logo', mark: 'Logo riêng', take: 'Chọn hình', noMark: 'Không đọc được hình này', without: 'Bỏ logo', where: 'Địa chỉ', house: 'Cửa hàng ở {at}', own: 'Địa chỉ riêng', like: 'shop.example.com', bad: 'Viết như shop.example.com', self: 'Đây là địa chỉ bạn đang làm việc', other: '{name} đã dùng địa chỉ này',
    put: 'Ở nơi bạn mua tên miền, thêm dòng này:', line: 'Loại CNAME, tên {host}, trỏ tới {to}', then: 'Nếu dùng máy chủ riêng, máy chủ cũng phải nhận {host}.', look: 'Kiểm tra ngay', looking: 'Đang kiểm tra', not: '{host} chưa trỏ về đây. Có thể mất tới một ngày.', here: '{host} đã trỏ về đây từ {day}', nobody: 'Liên kết, thư và giấy tờ dùng địa chỉ này. Ở đó chỉ có cửa hàng: không ai đăng nhập làm việc được.', gone: 'Bỏ địa chỉ', away: 'Đã bỏ {name}', back: 'Lấy lại', remove: 'Bỏ cửa hàng này',
  },
)

/** Which shop this page is about, where there is more than one. */
export function Which({ site }: { site: Site }) {
  const t = useShops(), box = useBox(), house = useHouse(); useAll('site')
  const all = shopsOf(box); if (all.length < 2) return null
  const to = (id: string) => goShop(all.find((one) => one.id === id))
  if (all.length > 4) return <div className="ws-shopd-which"><PickOne plain label={t.shops} value={site.id} onChange={to} options={all.map((one) => ({ value: one.id, label: calledOf(one, house) }))} /></div>
  return <div className="ws-shopd-which ws-layers" role="group" aria-label={t.shops}>{all.map((one) => <button key={one.id} type="button" aria-pressed={one.id === site.id} onClick={() => to(one.id)}>{calledOf(one, house)}</button>)}</div>
}

function Shelves({ only, onChange, wrong }: { only: string[] | undefined; onChange: (only: string[] | undefined) => void; wrong?: string | undefined }) {
  const t = useShops(), box = useBox(); useAll('table')
  const all = shelvesIn(box), several = new Set(all.map((one) => one.of)).size > 1, had = only ?? [], name = useId(); if (all.length < 2) return null
  return <div className="ws-shopd-shelves">
    <SegmentedControl label={t.sells} value={only ? 'some' : 'all'} onValueChange={(next) => onChange(next === 'all' ? undefined : had)} options={[{ value: 'all', label: t.all }, { value: 'some', label: t.some }]} />
    {only ? <div role="group" aria-label={t.some} aria-describedby={wrong ? name : undefined}>{all.map((one) => { const on = had.includes(one.id); return <button key={one.id} type="button" aria-pressed={on} onClick={() => onChange(on ? had.filter((id) => id !== one.id) : [...had, one.id])}>{on ? <Check aria-hidden="true" /> : null}{several ? `${one.of}: ${one.name}` : one.name}</button> })}</div> : null}
    {wrong ? <p id={name} role="alert">{wrong}</p> : null}
  </div>
}

export function Another({ onClose }: { onClose: () => void }) {
  const t = useShops(), box = useBox(), { toast } = useToast(), [name, setName] = useState(''), [only, setOnly] = useState<string[]>(), [tried, setTried] = useState(false)
  const make = (event: FormEvent) => {
    event.preventDefault(); setTried(true); if (!name.trim() || only?.length === 0) return
    const site = another(box, { name, only }); toast({ type: 'success', title: put(t.made, { name: name.trim() }) }); onClose(); goShop(site, 'look')
  }
  return <Sheet open title={t.another} onClose={onClose}><form className="ws-shopd-another" onSubmit={make}>
    <p>{t.why}</p>
    <Field label={t.name} {...(tried && !name.trim() ? { error: t.noName } : {})}>{(own) => <Input {...own} autoFocus maxLength={60} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />}</Field>
    <Shelves only={only} onChange={setOnly} wrong={tried && only?.length === 0 ? t.pick : undefined} />
    <Button type="submit">{t.make}</Button>
  </form></Sheet>
}

/** What a further shop is called, what it sells, and an address of its own for any of them. */
export function Where({ site, set }: { site: Site; set: (part: Partial<Shopfront>) => void }) {
  const t = useShops(), box = useBox(), house = useHouse(), { toast } = useToast(), shop = site.shop ?? {}, { host } = shop, [typed, setTyped] = useState(''), [wrong, setWrong] = useState('')
  const { is, look } = useAddress({ host, id: site.id, onHere: () => set({ hostAt: Date.now() }) }), at = `${location.host}${pathOf(site)}/`, input = useId()
  const give = () => {
    const said = hostSaid(typed), other = said && shopsOf(box).find((one) => one.id !== site.id && one.shop?.host === said)
    const why = !said ? t.bad : said === location.hostname.replace(/^www\./, '') ? t.self : other ? put(t.other, { name: calledOf(other, house) }) : ''
    setWrong(why); if (why) return
    set({ host: said, hostAt: undefined }); setTyped('')
  }
  const take = async (file: File | undefined) => { if (!file) return; const got = await takeLogo(file).catch(() => null); if (got) set({ logo: got.logo }); else toast({ type: 'error', title: t.noMark }) }
  return <>
    {shop.slug ? <Part title={t.who}>
      <Typed label={t.name} value={shop.name} onKeep={(name) => { if (name) set({ name }) }} />
      <div className="ws-shopd-mark">{shop.logo ? <LogoMark of={shop.logo} name={calledOf(site, house)} size={30} /> : null}
        <label className="ws-quiet"><ImageUp aria-hidden="true" />{shop.logo ? t.take : t.mark}<input type="file" accept="image/*" className="sr-only" onChange={(event) => { void take(event.target.files?.[0]); event.target.value = '' }} /></label>
        {shop.logo ? <button type="button" className="ws-quiet" aria-label={t.without} title={t.without} onClick={() => set({ logo: undefined })}><X aria-hidden="true" /></button> : null}</div>
    </Part> : null}
    <Part title={t.where} line={put(t.house, { at })}>
      {host ? <div className="ws-shopd-host" data-here={shop.hostAt ? '' : undefined}>
        <b>{shop.hostAt ? put(t.here, { host, day: dayWords(dayKey(shop.hostAt)) }) : host}</b>
        {shop.hostAt ? <p>{t.nobody}</p> : <><p>{t.put}<code>{put(t.line, { host, to: location.hostname })}</code>{put(t.then, { host })}</p>{is === 'not' ? <p role="status">{put(t.not, { host })}</p> : null}</>}
        <span>{shop.hostAt ? null : <Button size="sm" variant="outline" disabled={is === 'looking'} onClick={look}>{is === 'looking' ? t.looking : t.look}</Button>}<Button size="sm" variant="ghost" onClick={() => set({ host: undefined, hostAt: undefined })}>{t.gone}</Button></span>
      </div>
        : <Field label={t.own} {...(wrong ? { error: wrong } : {})}>{(own) => <span className="ws-shopd-give"><Input {...own} id={own.id ?? input} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={t.like} value={typed} onChange={(event) => { setTyped(event.target.value); setWrong('') }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); give() } }} />{typed ? <Button variant="outline" onClick={give}><Check aria-hidden="true" />OK</Button> : null}</span>}</Field>}
    </Part>
    <Part title={t.web} line={t.webWhy}>
      <Typed label={t.webAt} kind="url" or={t.webLike} value={said(shop.own?.at, house.lang)} onKeep={(text) => set({ own: text ? { ...shop.own, at: { ...shop.own?.at, [house.lang]: webAt(text) } } : undefined })} />
    </Part>
    {shelvesIn(box).length > 1 ? <Part title={t.sells}><Shelves only={shop.only} onChange={(only) => set({ only })} wrong={shop.only?.length === 0 ? t.pick : undefined} /></Part> : null}
  </>
}
