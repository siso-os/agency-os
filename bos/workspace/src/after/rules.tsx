// origin: siso build. What the house says about all of this: shelf words, care auto-messages, category care rules (off until enabled), and repair quote price list.
import { useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { Switch } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type CareGroupRule, type RepairRate } from '../base/model.ts'
import { RULE, shelfRule } from '../stock/word.ts'
import { tidyGroupRules } from './care.ts'
import { useT } from './say.ts'

export function Rules({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), may = isOwner(box.one('person', box.me)), now = shelfRule(house)
  const digits = minorDigits(house.currency), factor = 10 ** digits
  const [few, setFew] = useState(String(now.few)), [fresh, setFresh] = useState(String(now.fresh))
  const [tell, setTell] = useState(!!house.care?.tell)
  const [lockQuote, setLockQuote] = useState(!!house.care?.lockQuote)
  const [retDays, setRetDays] = useState(String(house.returns?.days ?? 0))
  const [retHold, setRetHold] = useState(String(house.returns?.holdHours ?? 48))
  const [retShip, setRetShip] = useState(() => {
    const fee = house.returns?.customerShipFee ?? 0
    return digits ? (fee / factor).toFixed(digits) : String(fee)
  })
  const [rates, setRates] = useState<{ id: string; name: string; price: string }[]>(() => (house.care?.rates ?? []).filter((r) => !r.off).map((r) => ({ id: r.id, name: r.name, price: digits ? (r.price / factor).toFixed(digits) : String(r.price) })))
  const [rules, setRules] = useState<{ id: string; group: string; words: string; months: string; source: string; on: boolean }[]>(() => (house.care?.rules ?? []).map((r) => ({ id: r.id, group: r.group, words: r.words, months: String(r.months), source: r.source ?? '', on: !!r.on })))
  const read = (said: string, most: number) => { const n = Number(said); return said.trim() && Number.isInteger(n) && n >= 0 && n <= most ? n : undefined }
  const a = read(few, 20), z = read(fresh, 90)
  const save = () => {
    if (a === undefined || z === undefined) return
    const nextRates: RepairRate[] = rates.flatMap((r) => { const n = Number(r.price.replaceAll(',', '').trim()); return r.name.trim() && Number.isFinite(n) && n > 0 ? [{ id: r.id, name: r.name.trim().slice(0, 120), price: Math.round(n * factor) }] : [] })
    const nextRules: CareGroupRule[] = tidyGroupRules(rules.map((r) => ({ id: r.id, group: r.group, words: r.words, months: Math.round(Number(r.months) || 0), ...(r.source.trim() ? { source: r.source.trim() } : {}), ...(r.on ? { on: true } : {}) })))
    const nextCare = {
      ...(house.care ?? {}),
      ...(tell ? { tell: true as const } : { tell: undefined }),
      ...(lockQuote ? { lockQuote: true as const } : { lockQuote: undefined }),
      ...(nextRates.length ? { rates: nextRates } : { rates: undefined }),
      ...(nextRules.length ? { rules: nextRules } : { rules: undefined }),
    }
    const hasCare = Object.values(nextCare).some((v) => v !== undefined)
    const parsedDays = Math.max(0, Math.min(365, Math.round(Number(retDays) || 0)))
    const parsedHold = Math.max(1, Math.min(720, Math.round(Number(retHold) || 48)))
    const parsedShip = Math.max(0, Math.round((Number(retShip.replaceAll(',', '').trim()) || 0) * factor))
    const nextReturns = parsedDays > 0 ? { days: parsedDays, holdHours: parsedHold, customerShipFee: parsedShip } : undefined
    box.patch('house', 'house', { shelf: a === RULE.few && z === RULE.fresh ? undefined : { few: a, fresh: z }, care: hasCare ? nextCare : undefined, returns: nextReturns })
    onDone()
  }
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <div className="ws-dlv-pair"><Field label={t.few} {...(a === undefined ? { error: '0–20' } : {})}>{(props) => <Input {...props} inputMode="numeric" value={few} disabled={!may} onChange={(event) => setFew(event.target.value)} />}</Field><Field label={t.fresh} {...(z === undefined ? { error: '0–90' } : {})}>{(props) => <Input {...props} inputMode="numeric" value={fresh} disabled={!may} onChange={(event) => setFresh(event.target.value)} />}</Field></div>
      <label className="ws-dlv-turn"><span>{t.tell}<small>{t.tellWhy}</small></span><Switch checked={tell} onCheckedChange={(on) => { if (may) setTell(on) }} label={t.tell} /></label>
      <section className="ws-aft-rules-sec">
        <h3 className="ws-dlv-h">{t.ratesTitle}</h3>
        <label className="ws-dlv-turn"><span>{t.ratesLock}<small>{t.ratesLockWhy}</small></span><Switch checked={lockQuote} onCheckedChange={(on) => { if (may) setLockQuote(on) }} label={t.ratesLock} /></label>
        {rates.map((r) => <div key={r.id} className="ws-dlv-pair">
          <Field label={t.rateName}>{(props) => <Input {...props} value={r.name} disabled={!may} onChange={(e) => setRates((all) => all.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x))} />}</Field>
          <Field label={`${t.ratePrice} (${house.currency})`}>{(props) => <Input {...props} inputMode="decimal" value={r.price} disabled={!may} onChange={(e) => setRates((all) => all.map((x) => x.id === r.id ? { ...x, price: e.target.value } : x))} />}</Field>
        </div>)}
        {may ? <Button type="button" variant="outline" size="sm" onClick={() => setRates((all) => [...all, { id: newId(), name: '', price: '' }])}>{t.rateAdd}</Button> : null}
      </section>
      <section className="ws-aft-rules-sec">
        <h3 className="ws-dlv-h">{t.groupCare}</h3>
        <p className="ws-dlv-soft">{t.groupCareWhy}</p>
        {rules.map((r) => <div key={r.id} className="ws-aft-rule-row">
          <div className="ws-dlv-pair">
            <Field label={t.groupName}>{(props) => <Input {...props} value={r.group} disabled={!may} onChange={(e) => setRules((all) => all.map((x) => x.id === r.id ? { ...x, group: e.target.value } : x))} />}</Field>
            <Field label={t.againEvery}>{(props) => <Input {...props} inputMode="numeric" value={r.months} disabled={!may} onChange={(e) => setRules((all) => all.map((x) => x.id === r.id ? { ...x, months: e.target.value } : x))} />}</Field>
          </div>
          <div className="ws-dlv-pair">
            <Field label={t.againWords}>{(props) => <Input {...props} value={r.words} disabled={!may} onChange={(e) => setRules((all) => all.map((x) => x.id === r.id ? { ...x, words: e.target.value } : x))} />}</Field>
            <Field label={t.careSource}>{(props) => <Input {...props} value={r.source} disabled={!may} onChange={(e) => setRules((all) => all.map((x) => x.id === r.id ? { ...x, source: e.target.value } : x))} />}</Field>
          </div>
          <label className="ws-dlv-turn"><span>{t.careOn}</span><Switch checked={r.on} onCheckedChange={(on) => { if (may) setRules((all) => all.map((x) => x.id === r.id ? { ...x, on } : x)) }} label={t.careOn} /></label>
        </div>)}
        {may ? <Button type="button" variant="outline" size="sm" onClick={() => setRules((all) => [...all, { id: newId(), group: '*', words: '', months: '6', source: '', on: false }])}>{t.againAdd}</Button> : null}
      </section>
      <section className="ws-aft-rules-sec">
        <h3 className="ws-dlv-h">{t.retSettings}</h3>
        <p className="ws-dlv-soft">{t.retSettingsWhy}</p>
        <div className="ws-dlv-pair">
          <Field label={t.retDays}>{(props) => <Input {...props} inputMode="numeric" value={retDays} disabled={!may} onChange={(e) => setRetDays(e.target.value)} />}</Field>
          <Field label={t.retHoldHours}>{(props) => <Input {...props} inputMode="numeric" value={retHold} disabled={!may} onChange={(e) => setRetHold(e.target.value)} />}</Field>
        </div>
        <Field label={`${t.retShipFee} (${house.currency})`}>{(props) => <Input {...props} inputMode="decimal" value={retShip} disabled={!may} onChange={(e) => setRetShip(e.target.value)} />}</Field>
      </section>
      {may ? <div className="ws-dlv-two"><Button type="submit">{t.save}</Button></div> : null}
    </form>
  )
}
