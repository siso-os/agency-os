// origin: siso build. A guide in the list: what it is called, who has read it, and what it is for you: to read, changed since you did, or read.
import type { ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import type { Amend, Doc, Tone } from '../base/model.ts'
import { Pop, PickList } from '../base/pop.tsx'
import { nameOf } from '../base/links.ts'
import { to } from '../base/words.ts'
import { readers, hasRead } from '../docs/pages.ts'
import { opening } from '../docs/door.ts'
import { fill } from '../profit/say.ts'
import { putOut } from './acts.ts'
import { useT } from './say.ts'
import { forThem, readingOf } from './ways.ts'

const LOOK: Record<Amend['state'], Tone> = { draft: 'neutral', open: 'info', yes: 'ok', no: 'warn', back: 'neutral' }
export const Stand = ({ is }: { is: Amend['state'] }) => { const t = useT(); return <span className="ws-tag" style={TONE[LOOK[is]]}>{t[`s_${is}`]}</span> }
export function Row({ href, mark, top, under, end }: { href: [string, ...string[]]; mark: ReactNode; top: ReactNode; under?: ReactNode; end?: ReactNode }) {
  return <li><a href={to(...href)}>{mark}<span><b>{top}</b>{under ? <small>{under}</small> : null}</span>{end}<ChevronRight aria-hidden="true" /></a></li>
}
export const Mark = ({ doc }: { doc: Doc }) => <span className="wy-mark"><Glyph icon={doc.icon} or="BookOpen" size={20} tile /></span>
export function GuideRow({ doc }: { doc: Doc }) {
  const t = useT(), me = useMe(), all = readers(useAll('person'), doc), done = all.filter((one) => hasRead(doc, one.id)).length, is = forThem(doc, me) ? readingOf(doc, me.id) : undefined
  return <Row href={['docs', doc.id]} mark={<Mark doc={doc} />} top={doc.title || t.untitled} under={done === all.length ? t.all : fill(t.have, { n: done, m: all.length })} end={is === 'read' ? <span className="wy-read" title={t.is_read}><Check aria-label={t.is_read} /></span> : is ? <span className="ws-tag" style={TONE[is === 'again' ? 'warn' : 'info']}>{t[`is_${is}`]}</span> : null} />
}
export function DraftRow({ doc }: { doc: Doc }) {
  const box = useBox(), t = useT(), { toast } = useToast(), teams = [...new Set(useAll('person').filter((one) => !one.left && !one.agent && one.team).map((one) => one.team))].sort((a, z) => a.localeCompare(z))
  return (
    <li className="wy-draft"><a href={to('docs', doc.id)}><Mark doc={doc} /><span><b>{doc.title || t.untitled}</b><small>{opening(doc.body, 90, nameOf(box))}</small></span></a>
      <Pop label={t.forWhom} align="end" trigger={<Button size="sm" variant="secondary">{t.putOut}</Button>}>{(close) => <PickList label={t.forWhom} find={false} items={[{ id: '', label: t.everybody }, ...teams.map((one) => ({ id: one, label: one }))]} onPick={(way) => { putOut(box, doc, way, t.asks); toast({ type: 'success', title: t.kept }); close() }} />}</Pop></li>
  )
}
