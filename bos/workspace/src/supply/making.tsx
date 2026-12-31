// origin: siso build. Lines of a supplier on their way to become products: how many are new, how many there already and how many without a price, the rule the
// price comes from, and each product with its colours. One press makes them.
import { useMemo, useState } from 'react'
import { Button, Switch, formatNumber } from '@siso-blocks/bos/ui'
import { Chips } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two, type Part } from '../base/list.tsx'
import type { SupplyMakes } from '../base/model.ts'
import { words } from '../base/words.ts'
import { minorDigits } from '@siso-blocks/bos'
import { hasRule, keepMakes, makesOf, planMake, runMake, type Making, type MakeStop } from './make.ts'
import { Amount } from './parts.tsx'
import { fill } from './say.ts'
import type { Their, Work } from './work.ts'

export const useMakeT = words({
  title: 'New products', fresh: '{n} lines are new on their list.', freshOne: '1 line is new on their list.', freshWhy: 'Nothing of yours is like them.', toProducts: 'Make them products', new: 'new', there: 'there already', priceless: 'without a price', stopped: 'cannot be made', says: 'new products', saysOne: 'new product', none: 'Nothing new in these lines', price: 'Our price', theirs: 'As they say', rule: 'Theirs and more on top', more: 'On top', ends: 'It ends in', any: 'as it comes', pictures: 'We may use their pictures', picturesWhy: 'Only when the supplier allows it. They stay at the supplier’s address.',
  go: 'Make {n} products', goOne: 'Make 1 product', match: 'Match {n}', cancel: 'Cancel', joins: 'joins {name}', kinds: '{n} colours', theirPrice: 'they ask {v}', ask: 'no price yet', twice: '{c} stands in their list twice, with different words', colour: 'You have {c} already', which: 'Which colour it is, is not said', name: 'It has no name', many: 'More colours than one product can have', table: 'There is no table to put it in', stops: 'These stay out', rest: 'and {n} more', axis: 'Colour', family: 'Family', off: 'other money',
}, {
  title: 'Sản phẩm mới', fresh: '{n} dòng mới trong danh sách của họ.', freshOne: '1 dòng mới trong danh sách của họ.', freshWhy: 'Chưa giống sản phẩm nào của mình.', toProducts: 'Tạo thành sản phẩm', new: 'mới', there: 'đã có', priceless: 'chưa có giá', stopped: 'không tạo được', says: 'sản phẩm mới', saysOne: 'sản phẩm mới', none: 'Không có gì mới trong các dòng này', price: 'Giá bán của mình', theirs: 'Theo giá họ ghi', rule: 'Giá của họ cộng thêm', more: 'Cộng thêm', ends: 'Số lẻ cuối', any: 'để nguyên', pictures: 'Được dùng ảnh của họ', picturesWhy: 'Chỉ khi nhà cung cấp cho phép. Ảnh vẫn nằm ở địa chỉ của họ.',
  go: 'Tạo {n} sản phẩm', goOne: 'Tạo 1 sản phẩm', match: 'Khớp {n}', cancel: 'Huỷ', joins: 'thêm vào {name}', kinds: '{n} màu', theirPrice: 'họ bán {v}', ask: 'chưa có giá', twice: '{c} có hai lần trong danh sách của họ, nội dung khác nhau', colour: 'Mình đã có {c}', which: 'Không ghi là màu nào', name: 'Không có tên', many: 'Nhiều màu hơn mức một sản phẩm có thể có', table: 'Chưa có bảng nào để đưa vào', stops: 'Những dòng này ở lại', rest: 'và {n} nữa', axis: 'Màu', family: 'Dòng', off: 'khác loại tiền',
})
const SHOWN = 60, TOPS = [2000, 3000, 5000, 8000, 10_000], ENDS = [0, 90, 95, 99]
export function MakePage({ picked, work, onDone, onCancel }: { picked: readonly Their[]; work: Work; onDone: (made: string[], matched: number) => void; onCancel: () => void }) {
  const t = useMakeT(), box = useBox(), house = useHouse(), had = useMemo(() => picked.map((one) => makesOf(box, one)).find(Boolean), [box, picked]), tells = picked.some((one) => one.line.sell), small = minorDigits(house.currency)
  const [makes, setMakes] = useState<SupplyMakes>(() => had ?? (tells ? {} : { percent: 5000, end: small ? 90 : 0 })), rule = hasRule(makes), plan = useMemo(() => planMake(box, picked, work.theirs, () => makes), [box, picked, work, makes])
  const groups = useMemo(() => { const by = new Map<string, Making[]>(); for (const one of plan.make) by.set(one.group, [...(by.get(one.group) ?? []), one]); return [...by.values()] }, [plan]), pictures = picked.some((one) => one.line.picture), sellers = [...new Set(picked.map((one) => one.seller))]
  const part = (id: string, sum: number, says: string, tone: Part['tone']): Part => ({ id, sum, shown: formatNumber(sum), says, tone }), stopWords = (one: Making) => fill(t[one.stop as MakeStop], { c: one.colour }), toMatch = plan.there.filter((one) => !one.held).length
  const run = () => { const made = box.together(() => { for (const one of sellers) keepMakes(box, one, makes); return runMake(box, plan, work.theirs, { colour: t.axis, family: t.family }) }); onDone(made, toMatch) }
  const ended = (n: number) => (small ? `.${String(n).padStart(2, '0')}` : String(n * 10).padStart(3, '0'))
  return (
    <div className="ws-fam">
      <Top figure={formatNumber(plan.products)} says={plan.products === 1 ? t.saysOne : plan.products ? t.says : t.none} parts={[part('new', plan.make.length - plan.priceless, t.new, 'ok'), part('priceless', plan.priceless, t.priceless, 'warn'), part('there', plan.there.length, t.there, 'neutral'), part('stop', plan.stop.length, t.stopped, 'crit')].filter((one) => one.sum)} />
      {plan.make.length ? <section className="ws-fam-rule">
        <div><h3>{t.price}</h3><Chips label={t.price} value={rule ? 'rule' : 'theirs'} onValueChange={(to) => { if (to) setMakes(to === 'rule' ? { ...makes, percent: makes.percent ?? 5000, end: makes.end ?? (small ? 90 : 0) } : { ...(makes.pictures ? { pictures: true } : {}) }) }} options={[...(tells ? [{ value: 'theirs', label: t.theirs }] : []), { value: 'rule', label: t.rule }]} /></div>
        {rule ? <><div><h3>{t.more}</h3><Chips label={t.more} value={String(makes.percent ?? 0)} onValueChange={(to) => { if (to) setMakes({ ...makes, percent: Number(to) }) }} options={[...new Set([...TOPS, makes.percent ?? 5000])].sort((a, z) => a - z).map((n) => ({ value: String(n), label: `${formatNumber(n / 100)} %` }))} /></div>
          <div><h3>{t.ends}</h3><Chips label={t.ends} value={makes.end === undefined ? 'any' : String(makes.end)} onValueChange={(to) => { if (!to) return; const { end: _end, ...rest } = makes; setMakes(to === 'any' ? rest : { ...rest, end: Number(to) }) }} options={[...ENDS.map((n) => ({ value: String(n), label: ended(n) })), { value: 'any', label: t.any }]} /></div></> : null}
        {pictures ? <div className="ws-fam-pics"><Switch label={t.pictures} checked={!!makes.pictures} onCheckedChange={(on: boolean) => { const { pictures: _had, ...rest } = makes; setMakes(on ? { ...rest, pictures: true } : rest) }} /><p>{t.picturesWhy}</p></div> : null}
      </section> : null}
      {groups.length ? <ul className="ws-fam-list">{groups.slice(0, SHOWN).map((some) => { const one = some[0]!, sums = some.flatMap((each) => each.cents ?? []), low = Math.min(...sums), under = [some.length > 1 ? `${fill(t.kinds, { n: formatNumber(some.length) })}: ${some.map((each) => each.colour).join(', ')}` : one.colour, one.joins ? fill(t.joins, { name: String(box.one('row', one.joins)?.values[box.one('table', box.one('row', one.joins)!.table)!.fields[0]!.id] ?? '') }) : '', one.their.who].filter(Boolean).join(' · '); return (
        <li key={one.group}><Two picture={one.picture ?? ''} top={one.name} under={under} /><span className="ws-fam-price"><b data-none={sums.length ? undefined : ''}>{sums.length ? <Amount cents={low} currency={house.currency} /> : t.ask}</b>{one.their.line.price ? <small>{fill(t.theirPrice, { v: '' })}<Amount cents={one.their.line.price} currency={one.their.currency} />{one.their.currency === house.currency ? null : ` · ${t.off}`}</small> : null}</span></li>) })}</ul> : null}
      {groups.length > SHOWN ? <p className="ws-fam-more">{fill(t.rest, { n: formatNumber(groups.length - SHOWN) })}</p> : null}
      {plan.stop.length ? <section><h3 className="ws-sup-h">{t.stops}</h3><ul className="ws-fam-list">{plan.stop.slice(0, SHOWN).map((one) => <li key={one.their.key}><Two top={one.name || one.their.code} under={`${one.their.code} · ${one.their.who}`} /><span className="ws-fam-price"><small className="text-crit">{stopWords(one)}</small></span></li>)}</ul></section> : null}
      <footer className="ws-fam-foot"><Button variant="outline" onClick={onCancel}>{t.cancel}</Button><Button disabled={!plan.make.length && !toMatch} onClick={run}>{plan.make.length ? (plan.products === 1 ? t.goOne : fill(t.go, { n: formatNumber(plan.products) })) : fill(t.match, { n: formatNumber(toMatch) })}</Button></footer>
    </div>
  )
}
