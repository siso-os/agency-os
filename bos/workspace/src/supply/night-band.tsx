// origin: siso build. One line over the codes in the morning: how many the night has ready, and the proven matches it took by itself with their way back. And the switch for those.
import { ArrowRight, Moon, RotateCcw } from 'lucide-react'
import { Button, Switch, formatNumber } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { fill, momentOf } from './say.ts'
import { useNightT, type NightView } from './use-night.ts'
import './from-them.css'

export { useNight } from './use-night.ts'
export function NightBand({ night, open, may, onOpen, onUndo }: { night: NightView; /** It is what is shown now. */ open: boolean; may: boolean; onOpen: () => void; onUndo: (batch: string) => void }) {
  const { t, at, took } = night, n = night.open.length; if (!n && !took.length) return null
  return <div className="ws-sup-night">
    {n ? <p><Moon aria-hidden="true" /><span>{fill(n === 1 ? t.readyOne : t.ready, { n: formatNumber(n), at: momentOf(at) })} {took.length ? null : t.still}</span>{open ? null : <Button size="sm" variant="outline" onClick={onOpen}>{t.see}<ArrowRight aria-hidden="true" /></Button>}</p> : null}
    {took.map((one) => <p key={one.batch}><RotateCcw aria-hidden="true" /><span>{fill(t.took, { n: formatNumber(one.n) })}</span>{may ? <Button size="sm" variant="outline" onClick={() => onUndo(one.batch)}>{t.undo}</Button> : null}</p>)}
  </div>
}
/** The rule of the house, under the lists it goes by. Only an owner turns it. */
export function NightRule() {
  const box = useBox(), t = useNightT(), house = useHouse(); if (!isOwner(box.one('person', box.me))) return null
  return <label className="fm-rule"><span><b>{t.rule}</b><small>{t.ruleWhy}</small></span><Switch hideLabel label={t.rule} checked={!!house.nightMatches} onCheckedChange={(on) => box.patch('house', 'house', { nightMatches: on ? true : undefined })} /></label>
}
