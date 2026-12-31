// origin: siso build. One automation: what it would say, saying it now, turning it on and off, and everything it said.
import { useState } from 'react'
import { Button, StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { isOwner } from '../base/line.ts'
import { go, to, when } from '../base/words.ts'
import { run, turn, wouldSay } from './acts.ts'
import { RuleForm } from './form.tsx'
import type { RoomRule } from './kinds.ts'
import { useTell } from './use-tell.ts'
import { placeSays, useT } from './words.ts'

export function OneRule({ one }: { one: RoomRule }) {
  const t = useT(), box = useBox(), me = useMe(), tell = useTell(), { name } = useClients(), [version, setVersion] = useState(0), past = useAll('roomrun').filter((each) => each.rule === one.id).sort((a, z) => z.at - a.at).slice(0, 20), byHand = one.when === 'by.hand', would = byHand ? wouldSay(box, one) : undefined, may = one.by === me.id || isOwner(me)
  return (
    <div className="ra-one">
      <header><StatusBadge tone={one.on ? 'ok' : 'quiet'}>{one.on ? t.on : t.off}</StatusBadge><p>{placeSays(name(one.client), box.one('clientroom', one.room)?.name)} · {t[one.when]}</p></header>
      {would && 'words' in would ? <section><h2>{t.would}</h2><blockquote>{would.words}</blockquote></section> : null}
      <div className="ra-acts">{byHand && one.on ? <Button onClick={() => tell(run(box, one), t.spoke)}>{t.say}</Button> : null}{may ? <Button variant="outline" onClick={() => tell(turn(box, one, !one.on))}>{one.on ? t.turnOff : t.turnOn}</Button> : null}<a href={to('talk', one.room)}>{t.toRoom}</a></div>
      <section><h2>{t.past}</h2>{past.length ? <ul>{past.map((each) => <li key={each.id}><span>{each.words}</span><time>{when(each.at)}</time></li>)}</ul> : <p className="ws-none">{t.nothing}</p>}</section>
      {may ? <section><RuleForm key={version} one={one} onDone={() => setVersion(version + 1)} /><Button variant="ghost" onClick={() => { box.drop('roomrule', one.id); go('room-automations') }}>{t.remove}</Button></section> : null}
    </div>
  )
}
