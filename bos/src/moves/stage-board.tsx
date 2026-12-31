// uihub: siso:bos-stage-board
// Work standing in its stages, side by side: what is where, how much it is worth, and what is stuck. Carry a card to the
// next stage with a mouse, a held finger or the keys, or send it from its own menu. A stage that will not take a card says
// why before it is dropped, and a move the server turns down puts the card back.
import { useMemo, useState, type ReactNode } from 'react'
import { useFollowing } from '../hooks/page.ts'
import { ChevronsLeft, ChevronsRight, EllipsisVertical, Lock, Plus } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import { nextOf, placed, useLift, type Spot } from './lift.ts'
import './moves.css'

export interface Stage { id: string; label: string; tone?: 'quiet' | 'info' | 'warn' | 'ok' | 'crit'; /** How many may stand here before it is too much. */ limit?: number; /** Starts as a narrow strip: done, lost. */ folded?: boolean }
export interface StageCard {
  id: string; stage: string; title: string; line?: string
  /** Whose it is. */
  who?: string; photo?: string
  /** Added up at the head of the stage. */
  value?: number
  due?: { text: string; tone?: 'warn' | 'crit' | 'quiet' }
  tags?: string[]
  picture?: string
  /** Why it cannot be moved by anyone now: "Waiting for approval". */
  locked?: string
  href?: string
}
export interface StageBoardProps extends BosCommon {
  stages: Stage[]
  /** In the order they stand. */
  cards: StageCard[]
  /** Leave it out and the board is for reading. Reject the promise and the card goes back. */
  onMove?: (card: StageCard, to: string, before: string | null) => void | Promise<unknown>
  /** true, or why not: "The invoice is not paid". Asked while the card is carried. */
  mayMove?: (card: StageCard, to: string) => true | string
  onOpen?: (card: StageCard) => void
  onAdd?: (stage: string) => void
  /** Writes a stage's sum: formatMoney. */
  sum?: (value: number) => string
  /** Cards drawn in each stage before "more". */
  show?: number
  /** At the end of each stage's head. */
  extra?: (stage: Stage) => ReactNode
}

/** Every stage's cards in order, with the moves not yet confirmed laid over them. */
export function standing(stages: readonly Stage[], cards: readonly StageCard[], moves: ReadonlyMap<string, Spot>): Record<string, string[]> {
  const order: Record<string, string[]> = Object.fromEntries(stages.map((stage) => [stage.id, [] as string[]]))
  for (const card of cards) if (!moves.has(card.id)) order[card.stage]?.push(card.id)
  for (const [id, spot] of moves) if (order[spot.list]) order[spot.list] = placed(order[spot.list]!, id, spot.before)
  return order
}

const NONE: ReadonlyMap<string, Spot> = new Map()
export function StageBoard({ stages, cards, onMove, mayMove, onOpen, onAdd, sum = formatNumber, show = 20, extra, status, why, onRetry, readOnly, className }: StageBoardProps) {
  const t = useBosT(), changes = !!onMove && !readOnly
  const [moves, setMoves] = useFollowing<ReadonlyMap<string, Spot>>(NONE, cards), [failed, setFailed] = useState<string | null>(null), [spoken, setSpoken] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({}), [more, setMore] = useState<Record<string, number>>({})
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]), order = useMemo(() => standing(stages, cards, moves), [stages, cards, moves])
  const name = (id: string) => byId.get(id)?.title ?? '', stageName = (id: string) => stages.find((stage) => stage.id === id)?.label ?? ''
  const accepts = (id: string, list: string): true | string => { const card = byId.get(id)!; return mayMove?.(card, list) ?? true }
  const send = (id: string, spot: Spot) => {
    const card = byId.get(id)
    if (!card || !onMove) return
    setFailed(null); setMoves((now) => new Map([...now].filter(([one]) => one !== id)).set(id, spot))
    const back = () => { setMoves((now) => new Map([...now].filter(([one]) => one !== id))); setFailed(card.title) }
    try { const answer = onMove(card, spot.list, spot.before); if (answer instanceof Promise) answer.catch(back) } catch { back() }
  }
  const { root, ghost, lifted, grip } = useLift({
    lists: stages.map((stage) => stage.id), order, accepts, onDrop: send, disabled: !changes,
    say: (what, id, spot, reason) => setSpoken(t(`say.${what}`, { name: name(id), stage: stageName(spot.list), place: (order[spot.list] ?? []).filter((one) => one !== id).indexOf(spot.before ?? '') + 1 || (order[spot.list] ?? []).length + 1, why: reason ?? '' })),
  })

  const inside = (card: StageCard) => <>
    {card.picture ? <img className="bos-stage-picture" src={card.picture} alt="" decoding="async" loading="lazy" draggable={false} /> : null}
    {card.tags?.length ? <span className="bos-stage-tags">{card.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</span> : null}
    <Trunc lines={2} className="bos-stage-title">{card.title}</Trunc>
    {card.line ? <Trunc className="bos-stage-line">{card.line}</Trunc> : null}
    {card.value !== undefined || card.due || card.who || card.locked ? <span className="bos-stage-foot">
      {card.value !== undefined ? <b>{sum(card.value)}</b> : null}
      {card.locked ? <span className="bos-stage-due"><Lock aria-hidden="true" /><Trunc>{card.locked}</Trunc></span> : card.due ? <span className="bos-stage-due" data-tone={card.due.tone}>{card.due.text}</span> : null}
      {card.who ? <Face name={card.who} src={card.photo} size={24} /> : null}
    </span> : null}
  </>
  const drawCard = (id: string, list: string) => {
    const card = byId.get(id)!, movable = changes && !card.locked
    const handle = movable ? grip(id, list) : {}
    return (
      <li key={id} className="bos-stage-card" data-lift={id} data-saving={moves.has(id) || undefined} data-held={lifted?.id === id && lifted.by === 'keys' ? '' : undefined} data-gone={lifted?.id === id && lifted.by === 'pointer' ? '' : undefined}>
        {card.href ? <a href={card.href} draggable={false} className="bos-stage-body" {...handle} aria-describedby={movable ? 'bos-stage-how' : undefined}>{inside(card)}</a>
          : <div role={onOpen || movable ? 'button' : undefined} tabIndex={onOpen || movable ? 0 : undefined} className="bos-stage-body" data-opens={onOpen ? '' : undefined} {...handle} onClick={onOpen ? () => onOpen(card) : undefined}
            onKeyDown={(event) => { if (event.key === 'Enter' && !lifted && event.target === event.currentTarget) onOpen?.(card); else if (movable) grip(id, list).onKeyDown(event) }} aria-describedby={movable ? 'bos-stage-how' : undefined}>{inside(card)}</div>}
        {movable ? <DropdownMenu>
          <DropdownMenuTrigger className="bos-stage-menu" data-no-lift="" aria-label={t('stage.move', { name: card.title })}><EllipsisVertical aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="bos-stage-choices"><p>{t('stage.to')}</p>{stages.map((stage) => { const may = stage.id === list ? t('stage.here') : accepts(id, stage.id); return <DropdownMenuItem key={stage.id} disabled={may !== true} onClick={() => send(id, { list: stage.id, before: null })}><i data-tone={stage.tone ?? 'quiet'} aria-hidden="true" /><span><Trunc>{stage.label}</Trunc>{may !== true ? <small>{may}</small> : null}</span></DropdownMenuItem> })}</DropdownMenuContent>
        </DropdownMenu> : null}
      </li>
    )
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('stage.label')} height={420}>{() => (
      <div className={['bos bos-stage', className].filter(Boolean).join(' ')}>
        <p className="sr-only" id="bos-stage-how">{changes ? t('stage.how') : ''}</p><p className="sr-only" role="status">{spoken}</p>
        {failed ? <p className="bos-stage-failed" role="alert">{t('stage.failed', { name: failed })}</p> : null}
        <div ref={root} className="bos-stage-room" data-lifting={lifted ? '' : undefined}>
          {stages.map((stage) => {
            const ids = order[stage.id]!, shut = !(open[stage.id] ?? !stage.folded) && lifted?.spot.list !== stage.id, over = stage.limit !== undefined ? ids.length - stage.limit : 0
            const total = ids.reduce((all, id) => all + (byId.get(id)?.value ?? 0), 0), refused = lifted && lifted.from !== stage.id ? accepts(lifted.id, stage.id) : true
            if (shut) return <section key={stage.id} className="bos-stage-strip" data-lift-list={stage.id} data-tone={stage.tone ?? 'quiet'} aria-label={stage.label}><button type="button" aria-expanded={false} aria-label={t('stage.unfold', { stage: stage.label })} onClick={() => setOpen({ ...open, [stage.id]: true })}><ChevronsRight aria-hidden="true" /><b>{formatNumber(ids.length)}</b><span>{stage.label}</span></button></section>
            const limit = show * (more[stage.id] ?? 1), shown = ids.slice(0, limit), slot = lifted && lifted.by === 'pointer' && lifted.spot.list === stage.id && !lifted.refused ? lifted : null
            // Carried with the keys, the card itself stands where it would land.
            const drawn = lifted?.by === 'keys' ? (lifted.spot.list === stage.id && !lifted.refused ? placed(shown, lifted.id, lifted.spot.before) : lifted.from === stage.id && lifted.refused ? shown : shown.filter((id) => id !== lifted.id)) : shown
            const gap = slot ? <li key="_gap" className="bos-stage-gap" style={{ blockSize: slot.height }} aria-hidden="true" /> : null
            return (
              <section key={stage.id} className="bos-stage-column" data-tone={stage.tone ?? 'quiet'} data-over={lifted && lifted.spot.list === stage.id && refused === true ? '' : undefined} data-refused={refused !== true || undefined} aria-label={stage.label}>
                <header>
                  <i aria-hidden="true" /><h3><Trunc>{stage.label}</Trunc></h3>
                  <span className="bos-stage-count" data-over={over > 0 || undefined} aria-label={stage.limit === undefined ? undefined : t('stage.of', { count: ids.length, limit: stage.limit })}>{formatNumber(ids.length)}{stage.limit === undefined ? '' : `/${formatNumber(stage.limit)}`}</span>
                  <span className="bos-stage-tools">{extra?.(stage)}{stage.folded ? <button type="button" aria-label={t('stage.fold', { stage: stage.label })} title={t('stage.fold', { stage: stage.label })} onClick={() => setOpen({ ...open, [stage.id]: false })}><ChevronsLeft aria-hidden="true" /></button> : null}{onAdd && !readOnly ? <button type="button" aria-label={t('stage.add', { stage: stage.label })} title={t('stage.add', { stage: stage.label })} onClick={() => onAdd(stage.id)}><Plus aria-hidden="true" /></button> : null}</span>
                  {total || ids.some((id) => byId.get(id)?.value !== undefined) ? <p>{sum(total)}</p> : null}
                </header>
                {refused !== true ? <p className="bos-stage-why"><Lock aria-hidden="true" />{refused}</p> : null}
                <ul data-lift-list={stage.id}>
                  {drawn.flatMap((id) => [slot && slot.spot.before === id ? gap : null, drawCard(id, stage.id)])}
                  {slot && (slot.spot.before === null || !shown.includes(slot.spot.before)) ? gap : null}
                  {!ids.length && !slot ? <li className="bos-stage-none">{t('stage.none')}</li> : null}
                </ul>
                {ids.length > limit ? <button type="button" className="bos-stage-more" onClick={() => setMore({ ...more, [stage.id]: (more[stage.id] ?? 1) + 1 })}>{t('stage.more', { count: formatNumber(ids.length - limit) })}</button> : null}
              </section>
            )
          })}
        </div>
        {lifted?.by === 'pointer' ? <div ref={ghost} className="bos-stage-ghost" data-refused={lifted.refused ? '' : undefined} style={{ inlineSize: lifted.width }} aria-hidden="true"><div className="bos-stage-card"><div className="bos-stage-body">{inside(byId.get(lifted.id)!)}</div></div>{lifted.refused ? <p>{lifted.refused}</p> : null}</div> : null}
      </div>
    )}</BosFrame>
  )
}
export { nextOf, placed }
