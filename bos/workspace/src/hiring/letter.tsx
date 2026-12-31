// origin: siso build. Words to somebody who applied, ready to be changed. Where mail leaves this house it goes from here; where it does not, it opens in their own mail program.
import { useState } from 'react'
import { ExternalLink, Send } from 'lucide-react'
import { Button, buttonVariants, Field, Input, Textarea } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import type { Hopeful, HopefulLetter, LetterIs, Opening } from './kinds.ts'
import { letterFor, newLetter } from './jobs.ts'
import { useHireT } from './words.ts'

/** `least`: what is done where nothing is written. */
export function Letter({ opening, one, is, when, mails, onSend, least }: { opening: Opening; one: Hopeful; is: LetterIs; /** The hour we meet at. */ when?: number; mails: boolean; onSend: (letter: HopefulLetter) => void; least?: { says: string; run: () => void } }) {
  const t = useHireT(), box = useBox(), house = useHouse(), me = useMe(), [said, setSaid] = useState(() => letterFor(house, opening, one, is, me.name, when)), whole = !!said.head.trim() && !!said.words.trim()
  const send = (hand?: true) => onSend(newLetter(box, is, said, hand))
  if (!one.email) return <div className="hr-letter"><p className="hr-quiet">{t.noAddress}</p>{least ? <footer><Button variant="outline" onClick={least.run}>{least.says}</Button></footer> : null}</div>
  return (
    <div className="hr-letter">
      <Field label={t.subject}>{(control) => <Input {...control} value={said.head} maxLength={160} onChange={(event) => setSaid({ ...said, head: event.target.value })} />}</Field>
      <Field label={t.letter}>{(control) => <Textarea {...control} rows={9} value={said.words} maxLength={6000} onChange={(event) => setSaid({ ...said, words: event.target.value })} />}</Field>
      {mails ? null : <p className="hr-quiet">{t.noMail}</p>}
      <footer>
        {mails ? <Button disabled={!whole} onClick={() => send()}><Send aria-hidden="true" />{is === 'no' ? t.sendNo : t.send}</Button> : <>
          <a className={buttonVariants({})} href={`mailto:${encodeURIComponent(one.email)}?subject=${encodeURIComponent(said.head)}&body=${encodeURIComponent(said.words)}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.mailOpen}</a>
          <Button variant="outline" disabled={!whole} onClick={() => send(true)}>{t.iSent}</Button>
        </>}
        {least ? <Button variant="ghost" onClick={least.run}>{least.says}</Button> : null}
      </footer>
    </div>
  )
}
