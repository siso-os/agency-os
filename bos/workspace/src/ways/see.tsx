// origin: a partner's queue of proposals, one at a time and drawn anew. What would come and what would go, in the page itself; agreed, turned down with a reason, or taken back.
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, TriangleAlert } from 'lucide-react'
import { Button, Field, Textarea, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useBox, useMe, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { NotHere } from '../base/nothing.tsx'
import { go, to, when } from '../base/words.ts'
import { compare } from '../docs/compare.ts'
import { Sheet } from '../docs/sheet.tsx'
import type { Block } from '../docs/door.ts'
import { fill } from '../profit/say.ts'
import { agree, takeBack, turnDown } from './acts.ts'
import { Stand } from './rows.tsx'
import { useT } from './say.ts'
import { hasMoved, mayWrite } from './ways.ts'
import './ways.css'

export function See({ id }: { id: string }) {
  const box = useBox(), t = useT(), { toast } = useToast(), me = useMe(), people = usePeople(), one = useOne('amend', id), doc = useOne('doc', one?.doc), [says, setSays] = useState(false), [why, setWhy] = useState(''), open = one?.state === 'open'
  const body = useMemo(() => (!one ? [] : open && doc ? compare(doc.body as Block[], one.body as Block[]) : (one.body as Block[])), [doc, one, open])
  if (!one || !doc) return <NotHere title={t.gone} line={t.goneLine} back={['ways']} backLabel={t.backAll} />
  const who = people.get(one.by), name = who?.name ?? '?', may = open && mayWrite(box, me, doc) && (one.by !== me.id || !!one.guide), moved = open && hasMoved(doc, one), by = one.said ? people.get(one.said.by)?.name ?? '?' : ''
  const yes = () => { agree(box, one, moved, { yes: t.toldYes, again: t.toldAgain }); toast({ type: 'success', title: t.agreed }); go('docs', doc.id) }, no = () => { if (!why.trim()) return; turnDown(box, one, why, t.toldNo); go('ways') }
  const more = [...(may ? [{ id: 'no', label: t.no, onSelect: () => setSays(true) }] : []), ...(open && one.by === me.id ? [{ id: 'back', label: t.takeBack, onSelect: () => { takeBack(box, one); go('ways') } }] : [])]
  return (
    <div className="ws-sheet wy-page wy-see">
      <header><a href={to('ways')}><ArrowLeft aria-hidden="true" />{t.backAll}</a><div><h1>{doc.title || t.untitled}</h1>{open ? null : <Stand is={one.state} />}{more.length ? <MoreMenu label={t.no} items={more} /> : null}{may ? <Do icon={<Check aria-hidden="true" />} label={moved ? t.agreeOver : t.agree} onClick={yes} /> : null}</div></header>
      <div className="wy-by"><Who person={who} size={40} /><span><b>{fill(t.by, { who: name })}</b><small>{when(one.at)}</small>{one.note ? <span>{one.note}</span> : null}</span></div>
      {one.said ? <p className="wy-said">{fill(one.state === 'yes' ? t.saidYes : t.saidNo, { who: by, why: one.said.why ?? '' })}</p> : null}
      {moved && may ? <p className="wy-moved"><TriangleAlert aria-hidden="true" />{t.moved}</p> : null}
      {says && may ? <form onSubmit={(event) => { event.preventDefault(); no() }}><Field label={t.whyNo}>{(props) => <Textarea {...props} autoFocus rows={2} maxLength={500} value={why} placeholder={fill(t.whyHint, { who: name })} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit" size="sm" disabled={!why.trim()}>{t.keepNo}</Button></form> : null}
      <article>{open && one.title.trim() !== doc.title.trim() ? <h2><del>{doc.title}</del> <ins>{one.title}</ins></h2> : null}<Sheet blocks={body} /></article>
    </div>
  )
}
