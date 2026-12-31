// uihub: account-detail
import { useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Button, DateBox, Select } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { to, when } from '../base/words.ts'
import { keeps, mayUse } from '../logins/logins.ts'
import { cents, minor } from '../money/sums.ts'
import type { AccountSource, Screen } from './contract.ts'
import type { Line } from './summary.ts'
import { useFrames, useScreen } from './use-screen.ts'
import { useT } from './words.ts'

function Live({ api, screen, stop }: { api: AccountSource; screen: Screen; stop: () => void }) {
  const t = useT(), { canvas, now } = useFrames(api, screen, stop)
  return <section aria-label={t.live}><canvas ref={canvas} role="img" aria-label={t.live}/>
    {screen.code && screen.code.until > now && <p>{t.code} <b>{screen.code.digits}</b> · {Math.ceil((screen.code.until - now) / 1000)}s</p>}
    <Button onClick={stop}>{t.end}</Button>
  </section>
}

export function Detail({ row, cost, renewal, online, launch, consumed }: { row: Line; cost: string; renewal: string; online: boolean; launch: boolean; consumed: () => void }) {
  const t = useT(), box = useBox(), house = useHouse(), me = useMe(), people = usePeople(), api = box.source.accounts
  const { login, meta } = row, seat = meta?.seat, req = meta?.request
  const { busy, error, session, open, stop, during } = useScreen(api, row.id, launch, consumed)
  const decide = (allow: boolean) => (api && req ? during(() => api.decide(row.id, req.id, allow)) : Promise.resolve())
  const keeper = keeps(login, me), personal = seat && seat.employee !== me.id
  const usage = (n: number) => seat?.unit === 'money' ? minor(n, house.currency) : String(n)
  return <div className="ac-one">
    {req && keeper && <section><h2>{people.get(req.agent)?.name} · {t.request}</h2>
      {req.state === 'waiting' ? <><p>{t.scope}</p>{req.until <= Date.now() ? <p>{t.expired}</p> : <div className="ac-buttons">
        <Button variant="outline" disabled={!online || busy} onClick={() => void decide(true)}>{t.yes}</Button>
        <Button variant="ghost" disabled={!api || busy} onClick={() => void decide(false)}>{t.no}</Button></div>}</>
      : <p>{req.state === 'done' ? t.done + ' · ' + req.count : req.state === 'denied' ? t.denied : req.state === 'running' ? t.running : t.error}</p>}
    </section>}
    {session && api ? <Live api={api} screen={session} stop={stop}/> :
      <div className="ac-buttons">{personal ? t.private : online && login.set ? <Button disabled={busy} onClick={() => void open()}>{busy ? t.opening : t.open}</Button> : !online ? t.offline : null}
      <a className="ws-quiet" href={to('people','logins',login.id)}>{t.manage}</a></div>}
    {error && <p role="alert">{t.failed}</p>}
    <dl>{[[t.owner, people.get(login.by)?.name], [t.client, meta?.client || house.name],
      [t.use, seat ? people.get(seat.employee)?.name : box.all('person').filter(person => mayUse(box, login, person)).map(p => p.name).join(', ')], [t.last, meta?.last ? when(meta.last) : t.never],
      [t.monthly, cost], [t.renewal, renewal]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
    {keeper && login.note && <p>{login.note}</p>}
    {seat && <section><h2>{seat.unit === 'money' ? t.budget : t.plan}</h2>
      <progress value={seat.used} max={seat.limit} aria-label={t.used}/>
      {usage(seat.used)} / {usage(seat.limit)} {seat.unit === 'messages' && t.messages} · {seat.month}</section>}
    {keeper && !!meta?.recent?.length && <section><h2>{t.history}</h2>
      <dl>{meta.recent.slice(-8).reverse().map((use, i) => <div key={i}><dt>{people.get(use.who)?.name} · {when(use.at)}</dt>
        <dd>{{ open: t.started, 'signed-in': t.signed, 'count-unread': t.counted, failed: t.error, ended: t.ended }[use.event]}</dd></div>)}</dl>
    </section>}
    {isOwner(me) && <Edit row={row}/>}
  </div>
}

function Edit({ row: { login, meta } }: { row: Line }) {
  const t = useT(), box = useBox(), house = useHouse(), [unit, choose] = useState<string>(meta?.seat?.unit ?? '')
  const currency = meta?.price?.currency ?? house.currency, [pays, setPays] = useState(() => typedOf(meta?.price?.cents, currency))
  const save = (form: HTMLFormElement) => {
    const data = new FormData(form), read = (key: string) => String(data.get(key) ?? '').trim()
    const seat = unit === 'money' || unit === 'messages' ? { employee: login.by, unit: unit as 'money' | 'messages', limit: Number(read('limit')), used: Number(read('used')), month: read('month') } : undefined
    const paid = cents(pays, currency)
    const next = { client: read('client'), commitment: read('commitment') || undefined, seat, price: paid ? { cents: paid, currency, every: read('every') === 'year' ? 'year' as const : 'month' as const, ...(read('renews') ? { renews: read('renews') } : {}) } : undefined }
    if (meta) box.patch('accounts', meta.id, next)
    else box.put('accounts', { ...next, id: login.id, at: Date.now(), by: box.me })
    form.closest('details')?.removeAttribute('open')
  }
  return <details><summary>{t.edit}</summary><form className="ws-field-form ac-form" onSubmit={e => { e.preventDefault(); save(e.currentTarget) }}>
    <label>{t.client}<input className="ws-box" name="client" maxLength={150} defaultValue={meta?.client ?? house.name}/></label>
    <MoneyBox label={t.pays} value={pays} onValueChange={setPays} currency={currency}/>
    <label>{t.every}<Select className="ws-box" name="every" defaultValue={meta?.price?.every ?? 'month'}><option value="month">{t.eachMonth}</option><option value="year">{t.eachYear}</option></Select></label>
    <label>{t.renewsOn}<DateBox className="ws-box" name="renews" defaultValue={meta?.price?.renews ?? ''}/></label>
    <label>{t.link}<input className="ws-box" name="commitment" maxLength={140} defaultValue={meta?.commitment}/></label>
    {(!login.who.length && !login.allowReveal) && <label>{t.choose}<Select className="ws-box" value={unit} onChange={e => choose(e.target.value)}>
      {!meta?.seat && <option value="">{t.none}</option>}<option value="messages">{t.messages}</option><option value="money">{t.budget}</option>
    </Select></label>}
    {unit && <><label>{t.month}<input className="ws-box" type="month" name="month" required defaultValue={meta?.seat?.month ?? new Date().toISOString().slice(0,7)}/></label>
      <label>{t.used}{unit === 'money' && ' · ' + house.currency + (minorDigits(house.currency) ? ' × ' + (1 / 10 ** minorDigits(house.currency)) : '')}<input className="ws-box" type="number" min="0" required name="used" defaultValue={meta?.seat?.used ?? 0}/></label>
      <label>{t.limit}{unit === 'money' && ' · ' + house.currency + (minorDigits(house.currency) ? ' × ' + (1 / 10 ** minorDigits(house.currency)) : '')}<input className="ws-box" type="number" min="1" required name="limit" defaultValue={meta?.seat?.limit}/></label></>}
    <Button type="submit" variant="outline">{t.save}</Button>
  </form></details>
}
