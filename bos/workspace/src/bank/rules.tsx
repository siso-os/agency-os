// origin: siso build. What was said for always: each rule is a sentence whose words can be changed where they stand, with what it did.
import { useState } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { StateNotice, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { newId, type Habit } from '../base/model.ts'
import { Pop, PickList } from '../base/pop.tsx'
import { didOf, heapsOf } from './books.ts'
import { HEAPS } from './heaps.ts'
import { fill, useT } from './said.ts'
import { useLines, useSum } from './use-bank.ts'

export function Rules() {
  const box = useBox(), t = useT(), me = useMe(), rules = [...useAll('habit')].sort((a, z) => z.at - a.at), accounts = useAll('account'), [made, setMade] = useState<string>(); useAll('entry')
  const add = () => setMade(box.put('habit', { id: newId(), words: '', way: 'out', heap: box.one('house', 'house')!.lang === 'vi' ? HEAPS.vi.out[3]! : HEAPS.en.out[3]!, by: box.me, at: Date.now() }).id)
  return (
    <div className="ws-bank-rules">
      <header><h2>{t.rules}</h2><Do icon={<Plus aria-hidden="true" />} label={t.addRule} data-square="" onClick={add} /></header>
      {rules.length ? <ul>{rules.map((one) => <Rule key={one.id} rule={one} fresh={one.id === made} />)}</ul> : <StateNotice kind="empty" title={t.noRules} why={t.noRulesWhy} />}
      {accounts.length ? <section className="ws-block"><h2>{t.alone}</h2><p className="ws-bank-why">{t.aloneWhy}</p><div className="ws-bank-alone">{accounts.map((one) => <Switch key={one.id} label={one.name} checked={!!one.alone} disabled={me.access !== 'owner'} onCheckedChange={(on) => box.patch('account', one.id, { alone: on || undefined, autoFeed: one.autoFeed ?? false })} />)}</div></section> : null}
    </div>
  )
}
function Rule({ rule, fresh }: { rule: Habit; fresh: boolean }) {
  const box = useBox(), t = useT(), lines = useLines(), sum = useSum(), did = didOf(box, rule.id), [words, setWords] = useState(rule.words), heaps = heapsOf(box, rule.way)
  const set = (part: Partial<Habit>) => box.patch('habit', rule.id, part), keep = () => { const said = words.trim(); if (!said) { if (!rule.words) box.drop('habit', rule.id); else setWords(rule.words) } else if (said !== rule.words) set({ words: said }) }
  return (
    <li data-off={rule.off || undefined}>
      <p>{t.rule1} <input className="ws-box" autoFocus={fresh} value={words} placeholder={t.ruleWords} aria-label={t.ruleWords} size={Math.max(8, words.length + 1)} onChange={(event) => setWords(event.target.value)} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /> {t.rule2} <Pop label={t.ruleHeap} trigger={<button type="button" className="ws-bank-heap">{rule.heap}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.ruleHeap} items={heaps.map((one) => ({ id: one, label: one }))} chosen={[rule.heap]} onPick={(heap) => { set({ heap }); close() }} onMake={(heap) => { set({ heap }); close() }} />}</Pop></p>
      <small>{did.many ? fill(t.did, { n: lines(did.many), sum: sum.plain(did.cents) }) : t.didNone}</small>
      <span className="ws-bank-ruled"><span className="ws-two" role="group" aria-label={t.way}>{(['out', 'in'] as const).map((way) => <button key={way} type="button" aria-pressed={rule.way === way} onClick={() => set({ way })}>{t.way} {way === 'in' ? t.ruleIn : t.ruleOut}</button>)}</span><Switch label={rule.off ? t.off : t.on} checked={!rule.off} onCheckedChange={(on) => set({ off: on ? undefined : true })} /><button type="button" className="ws-icon-button" aria-label={t.drop1} title={t.drop1} onClick={() => box.drop('habit', rule.id)}><Trash2 aria-hidden="true" /></button></span>
    </li>
  )
}
