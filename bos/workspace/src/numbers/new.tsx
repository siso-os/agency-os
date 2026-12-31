// origin: siso build. A new card in three presses: what it is about, then the drawing with your own numbers already in it.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, Banknote, Bot, Clock, CreditCard, Headset, ListTodo, Package, Plus, Receipt, ShoppingBag, Table2, Users } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { Nothing as Empty } from '../base/nothing.tsx'
import { Head as PageHead } from '../base/parts.tsx'
import { go, to, words } from '../base/words.ts'
import type { Question } from '../base/model.ts'
import { Drawing, Head } from './card.tsx'
import { FactRows, Spark } from './draw.tsx'
import { answerTo } from './facts.ts'
import { fits, readyFor, type Idea } from './fit.ts'
import { useSeen } from './hooks.ts'
import { SOURCE_WORDS, titleOf } from './names.ts'
import { addCard } from './start.ts'
import { WAYS } from './open.tsx'

const useT = words({ title: 'What do you want to see?', back: 'All of it', none: 'Nothing here to count yet', add: 'Add this card', tables: 'Tables', own: 'Ask your own question' }, { title: 'Bạn muốn xem gì?', back: 'Tất cả', none: 'Chưa có gì để tính', add: 'Thêm thẻ này', tables: 'Bảng', own: 'Tự đặt câu hỏi' })
const ICONS: Record<Exclude<Question['of'], 'table'>, ReactNode> = { orders: <ShoppingBag />, lines: <Receipt />, buyers: <Users />, money: <Banknote />, payments: <CreditCard />, stock: <Package />, hours: <Clock />, customers: <Headset />, checks: <ListTodo />, agents: <Bot /> }
const OF = ['orders', 'lines', 'buyers', 'money', 'payments', 'stock', 'hours', 'customers', 'checks', 'agents'] as const

function Source({ icon, name, ideas, href }: { icon: ReactNode; name: string; ideas: Idea[]; href: string }) {
  const box = useBox(), { lang } = useHouse(), lead = ideas.find((one) => one.as === 'number') ?? ideas[0], answer = lead && answerTo(box, lead.ask); if (!lead || !answer) return null
  return <li><a href={href}><h2>{icon}{name}</h2><div><Head answer={answer} /><small>{titleOf(box, lead, lang, 'number')}</small></div>{answer.step ? <Spark answer={answer} /> : null}</a></li>
}
/** One ready card. The small signs under it flick through the other drawings that fit the same answer. */
function Ready({ idea, onKeep }: { idea: Idea; onKeep: (idea: Idea) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [at, seen] = useSeen('300px'), [as, setAs] = useState(idea.as), answer = answerTo(box, idea.ask); if (!answer) return null
  const title = titleOf(box, idea, lang, as), ways = fits(answer)
  return <li><div ref={at} className="ws-num-face" data-as={as}>{seen ? <>{as === 'number' ? <><h3>{title}</h3><Head answer={answer} />{answer.step ? <Spark answer={answer} /> : <div className="ws-num-few"><FactRows facts={answer.facts} answer={answer} most={5} /></div>}</> : <><header><h3>{title}</h3>{idea.ask.figure === 'both' || as === 'ring' ? null : <Head answer={answer} />}</header><div inert className="ws-num-inert"><Drawing key={as} ask={idea.ask} as={as} label={title} /></div></>}</> : null}</div>
    <button type="button" className="ws-num-keep" aria-label={`${t.add}: ${title}`} onClick={() => { onKeep({ ask: idea.ask, as }) }}><span><Plus aria-hidden="true" />{t.add}</span></button>
    {ways.length > 1 ? <div role="radiogroup" aria-label={title}>{ways.map((one) => <button key={one} type="button" role="radio" aria-checked={one === as} aria-label={WAYS[one][lang === 'vi' ? 1 : 0]} title={WAYS[one][lang === 'vi' ? 1 : 0]} onClick={() => { setAs(one) }} />)}</div> : null}
  </li>
}
export function New({ panel, of, table: id }: { panel: string; of?: string; table?: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), tables = [...useAll('table')].sort((a, z) => a.order - z.order), l = lang === 'vi' ? 1 : 0; useAll('row'); useAll('bill')
  const table = of === 'table' ? tables.find((one) => one.id === id) : undefined, known = OF.find((one) => one === of)
  if (!table && !known) {
    const sources = [...OF.map((one) => ({ id: one as string, name: SOURCE_WORDS[one][l], icon: ICONS[one], ideas: readyFor(box, one), href: to('numbers', 'board', panel, 'new', one) })), ...tables.map((one) => ({ id: one.id, name: one.name, icon: <Glyph icon={one.icon} />, ideas: readyFor(box, 'table', one.id), href: to('numbers', 'board', panel, 'new', 'table', one.id) }))].filter((one) => one.ideas.length)
    return <div className="ws-sheet ws-num-new"><a data-up="" className="ws-num-back" href={to('numbers', 'board', panel)}><ArrowLeft aria-hidden="true" /><Name panel={panel} /></a><PageHead title={t.title}><button type="button" className="ws-tool" onClick={() => { const first = sources[0]?.ideas[0] ?? { ask: { of: 'orders' as const, figure: 'total', by: 'channel' }, as: 'bars' as const }; go('numbers', 'card', addCard(box, panel, first).id) }}><Plus aria-hidden="true" /><span>{t.own}</span></button></PageHead>{sources.length ? <ul className="ws-num-sources">{sources.map((one) => <Source key={one.href} {...one} />)}</ul> : <Nothing />}</div>
  }
  const ideas = readyFor(box, table ? 'table' : known!, table?.id)
  return <div className="ws-sheet ws-num-new"><a data-up="" className="ws-num-back" href={to('numbers', 'board', panel, 'new')}><ArrowLeft aria-hidden="true" />{t.back}</a><PageHead title={table?.name ?? SOURCE_WORDS[known!][l]} />{ideas.length ? <ul className="ws-num-ready">{ideas.map((one) => <Ready key={`${one.as}${JSON.stringify(one.ask)}`} idea={one} onKeep={(idea) => { go('numbers', 'board', panel, 'at', addCard(box, panel, idea).id) }} />)}</ul> : <Nothing />}</div>
}
/** A business that has only begun: the three places its first figures come from. */
export function Nothing() {
  const t = useT(), { lang } = useHouse(), l = lang === 'vi' ? 1 : 0
  return <Empty scene="workshop-bench" picture="reports" title={t.none} under>{([['tables', <Table2 key="t" aria-hidden="true" />, t.tables], ['money', <Banknote key="m" aria-hidden="true" />, SOURCE_WORDS.money[l]], ['checks', <ListTodo key="c" aria-hidden="true" />, SOURCE_WORDS.checks[l]]] as const).map(([id, icon, label]) => <a key={id} className="ws-tool" href={to(id)}>{icon}<span>{label}</span></a>)}</Empty>
}
const Name = ({ panel }: { panel: string }) => useBox().one('panel', panel)?.name ?? '…'
