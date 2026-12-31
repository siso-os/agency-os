// origin: siso build. One thing that waits for their yes, inside an answer: what it changes, before beside after, the yes, what became of it, and the way back.
import { Check, CornerUpLeft } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Changes } from '../agents/deed.tsx'
import { to } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { turnsBack } from './deed.ts'
import { HoldButton } from './hold.tsx'
import { useAskWords } from './say.ts'
import type { Acted, Talk, Turn } from './talk.ts'
import { usePlan } from './use-plan.ts'

export default function Act({ id, turn, talk, modules }: { id: string; turn: Turn; talk: Talk; modules: Module[] }) {
  const t = useAskWords(), did = turn.did?.[id], fresh = usePlan(id, modules, !did), plan = did?.plan ?? fresh
  if (plan === undefined) return <div className="ask-act" aria-busy="true" />
  if (!plan) return <div className="ask-act"><p className="ask-quiet">{t.before}</p></div>
  return <div className="ask-act" data-is={did?.end?.is}>
    <p><b>{plan.title}</b>{plan.line ? <small>{plan.line}</small> : null}</p>
    {plan.lines.length ? <ul className="ask-turns-to">{plan.lines.map((one) => <li key={one.id}><span><b>{one.title}</b>{one.value ? <em>{one.value}</em> : null}</span><small>{one.was ? <><s>{one.was}</s><i aria-hidden="true">→</i><span className="sr-only">{t.becomes}</span></> : null}<strong>{one.now}</strong></small></li>)}</ul> : null}
    {plan.rows.length ? <Changes changes={plan.rows} /> : null}
    {!did && plan.leaves ? <p className="ask-quiet">{t.leaves}</p> : null}
    {!did && plan.bars ? <p className="ask-became" role="status" data-is="refused"><span>{t.bars.replace('{why}', plan.bars)}</span></p> : null}
    {did ? <Became did={did} onUndo={() => talk.unact(turn.id, id)} onAgain={() => talk.forget(turn.id, id)} />
      : <div className="ask-do">{plan.bars ? null : plan.heavy ? <HoldButton again={t.pressAgain} longer={t.holdOn} onDone={() => { void talk.act(turn.id, plan, modules) }}>{t.hold.replace('{yes}', plan.label.toLocaleLowerCase())}</HoldButton> : <Button size="sm" onClick={() => { void talk.act(turn.id, plan, modules) }}>{plan.label}</Button>}<a href={plan.href}>{t.openIt}</a></div>}
  </div>
}
/** What the book says came of it, and nothing before the book says so. */
function Became({ did, onUndo, onAgain }: { did: Acted; onUndo: () => void; onAgain: () => void }) {
  const t = useAskWords(), { end, back } = did
  if (back) return <p className="ask-became" role="status" data-is="back">{back.is === 'refused' ? t.undoRefused.replace('{why}', back.why) : back.is === 'asks' ? <>{t.undoAsks} <a href={to('yes', back.deed)}>{t.openIt}</a></> : { going: t.undoing, back: t.undone, some: t.undoneSome, moved: t.undoneNot }[back.is]}</p>
  if (!end) return <p className="ask-became" role="status" data-is="going">{t.doing}</p>
  if (end.is === 'done') return <div className="ask-became" role="status" data-is="done"><Check aria-hidden="true" /><span>{t.isDone}</span>{did.laid?.length && turnsBack(did.laid) ? <button type="button" onClick={onUndo}><CornerUpLeft aria-hidden="true" />{t.undo}</button> : null}</div>
  return <div className="ask-became" role="status" data-is={end.is}><span>{end.is === 'in' ? (end.more === 1 ? t.in1 : t.in.replace('{n}', String(end.more))) : end.is === 'refused' ? t.refused.replace('{why}', end.why) : t[end.is]}</span>{end.is === 'moved' || end.is === 'stuck' || end.is === 'refused' ? <button type="button" onClick={onAgain}>{t.lookAgain}</button> : null}</div>
}
