// origin: siso build. One figure as a whole page: how it stands, the sentence it was asked with, what moved it, every way to draw it, and all it is made of.
import { useState } from 'react'
import { ArrowLeft, Bell, Bookmark, Copy, Download, Ellipsis, FileSpreadsheet, FileText, Image, LayoutDashboard, Lock, Mail, Table2, Target, Trash2, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Card, Drawn, Question } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Figured, Unread } from '../base/reading.tsx'
import { useClosed } from '../roles/sees.ts'
import { count, go, to, words } from '../base/words.ts'
import { Aim } from './aim.tsx'
import { Sentence } from './ask.tsx'
import { besideOf, Drawing, headOf } from './card.tsx'
import { fully } from './days.ts'
import { FactRows, Figures } from './draw.tsx'
import { answerTo, because, behind, moveOf, needs, refuseAsk } from './facts.ts'
import { drawnAs, fits } from './fit.ts'
import { useAnswer } from './hooks.ts'
import { FIGURE_WORDS, figureOf, titleOf } from './names.ts'
import { readyCards, readyPage } from './ready.ts'
import { movedBy, MoveChip, Roll } from './roll.tsx'
import { sendIt, watchIt } from './send-ui.tsx'
import { addCard, newPanel, panelsOf } from './start.ts'
import { useN } from './track.tsx'

const useT = words(
  {
    back: 'Reports', goal: 'Set a goal', goalOf: 'Its goal', more: 'More', copy: 'Copy the link', copied: 'Copied. Paste it in a chat or a page.',
    away: 'Take this card away', moved: 'What moved it', other: 'Draw it as', made: 'What it is made of', table: 'The figures', rows: 'row|rows',
    name: 'Name of this card', all: 'Show all of it', next: 'more', gone: 'This card is not here any more, or not for you to see.',
    others: 'Currencies are shown separately and never summed.', board: 'Move to',
    export: 'Download or mail', csv: 'As a CSV file', xlsx: 'As an Excel file', png: 'As a picture', mail: 'By mail every week', mailAll: 'All of “{name}” by mail every week',
    alert: 'Tell me when', keep: 'Keep it', kept: 'Kept on {name}.', first: 'Overview',
  },
  {
    back: 'Báo cáo', goal: 'Đặt mục tiêu', goalOf: 'Mục tiêu', more: 'Thêm', copy: 'Sao chép liên kết', copied: 'Đã chép. Dán vào tin nhắn hoặc trang.',
    away: 'Bỏ thẻ này', moved: 'Vì sao thay đổi', other: 'Vẽ kiểu khác', made: 'Gồm những gì', table: 'Bảng số', rows: 'dòng',
    name: 'Tên thẻ', all: 'Xem tất cả', next: 'nữa', gone: 'Thẻ này không còn nữa, hoặc bạn không được xem.',
    others: 'Các loại tiền tệ được hiển thị riêng, không cộng gộp.', board: 'Chuyển sang',
    export: 'Tải về hoặc gửi', csv: 'Tệp CSV', xlsx: 'Tệp Excel', png: 'Hình ảnh', mail: 'Gửi email hằng tuần', mailAll: 'Gửi cả “{name}” qua email hằng tuần',
    alert: 'Báo khi', keep: 'Giữ lại', kept: 'Đã giữ trên {name}.', first: 'Tổng quan',
  },
)
/** Called once for a part that was pressed: what stands behind it comes into sight. */
const arrive = (at: HTMLElement | null) => { at?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
const MOST = 40

export function OpenCard({ id, at }: { id: string; at?: string }) {
  const card = useOne('card', id), t = useT()
  return card ? <Whole card={card} at={at === '-' ? undefined : at} /> : <NotHere title={t.gone} back={['numbers']} backLabel={t.back} />
}

export function OpenReady({ pageId, cardId, at }: { pageId: string; cardId: string; at?: string }) {
  const { lang } = useHouse(), t = useT(), page = readyPage(pageId)
  const initial = page ? readyCards(page, lang).find((one) => one.id === cardId) : undefined
  const [draftAsk, setDraftAsk] = useState<Question | null>(null)
  const [draftAs, setDraftAs] = useState<Drawn | undefined>(undefined)
  if (!page || !initial) return <NotHere title={t.gone} back={['numbers']} backLabel={t.back} />
  const card: Card = { ...initial, ask: draftAsk ?? initial.ask, as: draftAs ?? initial.as }
  return (
    <Whole
      card={card}
      at={at === '-' ? undefined : at}
      readyId={page.id}
      readyTitle={page.name[lang]}
      onChangeAsk={(next) => { setDraftAsk(next); setDraftAs(undefined) }}
      onChangeAs={setDraftAs}
    />
  )
}

function Whole({
  card,
  at,
  readyId,
  readyTitle,
  onChangeAsk,
  onChangeAs,
}: {
  card: Card
  at?: string
  readyId?: string
  readyTitle?: string
  onChangeAsk?: (next: Question) => void
  onChangeAs?: (next: Drawn) => void
}) {
  const box = useBox(), t = useT(), n = useN(), { lang } = useHouse(), { toast } = useToast()
  const panels = useAll('panel'), goals = useAll('goal')
  const denied = refuseAsk(box, box.me, card.ask)
  const answer = useAnswer(card.ask, !denied), closed = useClosed(needs(box, card.ask)), since = useQuietSince()
  const [asTable, setAsTable] = useState(false), [most, setMost] = useState(MOST)
  const title = titleOf(box, card, lang, card.as)
  const panel = panels.find((one) => one.id === card.panel)
  const backHref = readyId ? to('numbers', 'ready', readyId) : to('numbers', 'board', card.panel)
  const back = <a data-up="" className="ws-num-back" href={backHref}><ArrowLeft aria-hidden="true" />{readyTitle ?? panel?.name ?? t.back}</a>

  if (denied) return <div className="ws-sheet ws-num-open">{back}<h1>{title}</h1><p className="ws-num-empty"><Lock aria-hidden="true" /><span>{denied}</span></p></div>
  if (closed) return <div className="ws-sheet ws-num-open">{back}<h1>{title}</h1><p className="ws-num-empty"><Figured of={closed} say={() => null} /></p></div>
  if (!answer) return <div className="ws-sheet ws-num-open">{back}<NotHere bare title={n.gone} onBack={() => { if (!readyId) box.drop('card', card.id); go('numbers') }} backLabel={readyId ? t.back : t.away} /></div>

  const as = drawnAs(answer, card.as), { value, when, move } = headOf(answer, box), beside = besideOf(answer, { when, move }, n, lang === 'vi' ? 1 : 0)
  const read = heldBack(value === null ? '–' : answer.unit.whole(value), since)
  const figure = card.ask.of === 'table' ? undefined : figureOf(card.ask)
  const moved = move && movedBy(move, answer.unit, figure, lang)
  const year = card.ask.step && !answer.stands ? moveOf(box, card.ask, Date.now(), true) : null
  const yearly = year?.was ? movedBy(year, answer.unit, figure, lang) : null
  const why = move && !answer.stands ? because(box, card.ask, move) : []
  const many = card.ask.many ?? answer.dots.length
  const long = answer.step && !answer.lines.length && !answer.stands && many <= 60 && as !== 'year' ? answerTo(box, { ...card.ask, many: many * 2 }) : null
  const before = long && answer.dots.length ? answer.dots.map((one) => { const spot = long.dots.findIndex((each) => each.key === one.key) - many; return long.dots[spot]?.value ?? null }) : undefined
  const ghost = before && before.filter((one) => one !== null && one !== 0).length * 2 > before.length ? before : undefined
  const part = at?.startsWith('p~') ? why.find((one) => `p~${one.key}` === at) : undefined
  const some = part ? { label: part, facts: part.facts } : at ? behind(answer, at) : { facts: answer.facts, label: undefined }
  const goal = goals.find((one) => one.id === card.goal || JSON.stringify([one.ask.of, one.ask.table, one.ask.figure, one.ask.view]) === JSON.stringify([card.ask.of, card.ask.table, card.ask.figure, card.ask.view]))
  const open = (key: string) => {
    if (readyId) go('numbers', 'ready', readyId, 'card', card.id, key ? `at~${key}` : '')
    else go('numbers', 'card', card.id, 'at', key || '-')
  }
  const called = some.label && (answer.step && answer.dots.some((one) => one.key === some.label!.key) ? fully(some.label.key, answer.step) : some.label.label)
  const large = as === 'number' ? (answer.step ? 'line' : 'list') : as

  const exportAs = async (fmt: 'csv' | 'xlsx' | 'png') => {
    const mod = await import('./export.ts')
    if (fmt === 'csv') mod.downloadBytes(mod.asFile(mod.reportCsv(answer, lang)), mod.safeFileName(title, 'csv'), 'text/csv;charset=utf-8')
    else if (fmt === 'xlsx') mod.downloadBytes(mod.reportXlsx([{ title, answer }], lang), mod.safeFileName(title, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    else await mod.downloadReportPng(answer, lang, title, document.documentElement.dataset.theme === 'dark')
  }

  const saveToBoard = () => {
    const on = panelsOf(box)[0] ?? newPanel(box, t.first)
    const made = addCard(box, on.id, { ask: card.ask, as, name: title })
    toast({ type: 'success', title: t.kept.replace('{name}', on.name) })
    go('numbers', 'card', made.id)
  }

  const extraCurs = answer.currencies.length > 1 ? answer.currencies.slice(1) : []

  return <div className="ws-sheet ws-num-open">
    <nav>{back}<span>
      {readyId ? <button type="button" className="ws-tool" onClick={saveToBoard}><Bookmark aria-hidden="true" /><span>{t.keep}</span></button> : null}
      <Pop label={t.export} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool"><Download aria-hidden="true" /><span>{t.export}</span></button>}>{(close) => <>
        <button type="button" onClick={() => { close(); void exportAs('csv') }}><FileText aria-hidden="true" />{t.csv}</button>
        <button type="button" onClick={() => { close(); void exportAs('xlsx') }}><FileSpreadsheet aria-hidden="true" />{t.xlsx}</button>
        <button type="button" onClick={() => { close(); void exportAs('png') }}><Image aria-hidden="true" />{t.png}</button>
        <button type="button" onClick={() => { close(); sendIt(box, readyId ? { ready: readyId } : { card: card.id }, readyId ? readyTitle ?? title : title) }}><Mail aria-hidden="true" />{readyId ? t.mailAll.replace('{name}', readyTitle ?? title) : t.mail}</button>
      </>}</Pop>
      <button type="button" className="ws-tool" onClick={() => { watchIt(box, card.ask, title, readyId ? undefined : card.id) }}><Bell aria-hidden="true" /><span>{t.alert}</span></button>
      {goal ? <a className="ws-tool" href={to('numbers', 'goal', goal.id)}><Target aria-hidden="true" /><span>{t.goalOf}</span></a> : <Pop label={t.goal} align="end" trigger={<button type="button" className="ws-tool"><Target aria-hidden="true" /><span>{t.goal}</span></button>}><Aim ask={card.ask} onDone={(one) => { go('numbers', 'goal', one.id) }} /></Pop>}
      {!readyId ? (
        <Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>
          <button type="button" onClick={() => { close(); void navigator.clipboard.writeText(`${location.origin}${location.pathname}${to('numbers', 'card', card.id)}`).then(() => { toast({ type: 'success', title: t.copied }) }) }}><Copy aria-hidden="true" />{t.copy}</button>
          {panels.filter((one) => one.id !== card.panel).map((one) => <button key={one.id} type="button" onClick={() => { close(); box.patch('card', card.id, { panel: one.id }) }}><LayoutDashboard aria-hidden="true" />{t.board} {one.name}</button>)}
          <button type="button" data-danger="" onClick={() => { close(); box.drop('card', card.id); go('numbers', 'board', card.panel) }}><Trash2 aria-hidden="true" />{t.away}</button>
        </>}</Pop>
      ) : null}
    </span></nav>
    <header>
      <div>
        {readyId ? <h1 className="ws-num-name">{title}</h1> : <input key={title} className="ws-num-name" defaultValue={title} aria-label={t.name} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} onBlur={(event) => { const name = event.target.value.trim(); if (name !== title) box.patch('card', card.id, { name: name || undefined }) }} />}
        <strong>{read.is === 'read' ? <Roll text={read.value} /> : '—'}</strong>{read.is === 'unread' ? <Unread since={read.since} /> : null}
        {extraCurs.length ? <div className="ws-num-curs">{extraCurs.map((c) => <span key={c.currency} className="ws-num-cur">{c.currency}: {c.all === null ? '–' : c.unit.say(c.all)}</span>)}</div> : null}
        <p>{beside.when ? <span>{figure === 'both' ? `${FIGURE_WORDS['left']![lang === 'vi' ? 1 : 0]}, ` : ''}{beside.when}</span> : null}{moved ? <span><MoveChip moved={moved} /> {beside.vs}</span> : null}{yearly && card.ask.compare !== 'year' ? <span><MoveChip moved={yearly} /> {n.vsyear}</span> : null}</p>
      </div>
      {why.length ? <section><h2>{t.moved}</h2><ol>{why.map((one) => <li key={one.key}><button type="button" onClick={() => { open(`p~${one.key}`) }}><b data-way={one.by > 0 ? 1 : -1}>{one.by > 0 ? '+' : '−'}{answer.unit.whole(Math.abs(one.by))}</b><span>{one.person ? <Faces ids={[one.person]} size={20} /> : null}{one.label}</span></button></li>)}</ol></section> : null}
    </header>
    <Sentence card={card} onChange={onChangeAsk} />
    {asTable ? <Figures answer={answer} onOpen={open} /> : <Drawing key={`${large}${JSON.stringify(card.ask)}`} ask={card.ask} as={large} label={title} small={false} height={['lying', 'list', 'year', 'pivot', 'table'].includes(large) ? undefined : 380} onOpen={open} before={large === 'line' || large === 'bars' ? ghost : undefined} />}
    <div className="ws-num-ways" role="group" aria-label={t.other}>
      {fits(answer).map((one) => (
        <button key={one} type="button" aria-pressed={!asTable && one === as} aria-label={WAYS[one][lang === 'vi' ? 1 : 0]} title={WAYS[one][lang === 'vi' ? 1 : 0]} onClick={() => { setAsTable(false); if (one !== as) { if (onChangeAs) onChangeAs(one); else box.patch('card', card.id, { as: one }) } }}>
          <span inert>{one === 'number' ? <strong>{read.is === 'unread' ? '—' : value === null ? '–' : answer.unit.short(value)}</strong> : <Drawing ask={card.ask} as={one} label="" height={84} />}</span>
          <small>{WAYS[one][lang === 'vi' ? 1 : 0]}</small>
        </button>
      ))}
      <button type="button" aria-pressed={asTable} onClick={() => { setAsTable(!asTable) }}><span><Table2 aria-hidden="true" /></span><small>{t.table}</small></button>
    </div>
    <section className="ws-num-made" key={at} ref={at ? arrive : undefined}>
      <header><h2>{called || t.made}</h2><span>{count(some.facts.length, t.rows)}</span>{at ? <button type="button" className="ws-tool" onClick={() => open('')}><X aria-hidden="true" />{t.all}</button> : null}</header>
      <FactRows facts={some.facts} answer={answer} most={most} links />
      {some.facts.length > most ? <button type="button" className="ws-num-more" onClick={() => { setMost(most + 200) }}>{count(some.facts.length - most, t.next)}</button> : null}
      {answer.currencies.length > 1 ? <p className="ws-none">{t.others}</p> : null}
    </section>
  </div>
}
export const WAYS: Record<ReturnType<typeof fits>[number], [en: string, vi: string]> = { number: ['A figure', 'Một con số'], line: ['A line', 'Đường'], bars: ['Bars', 'Cột'], stack: ['Stacked', 'Cột chồng'], stream: ['A stream', 'Dòng chảy'], lines: ['Lines', 'Nhiều đường'], slope: ['Before and now', 'Trước và nay'], lying: ['Rows', 'Thanh ngang'], ring: ['A ring', 'Vòng tròn'], hundred: ['A hundred squares', 'Một trăm ô'], nest: ['Boxes by size', 'Ô lớn nhỏ'], spread: ['How it spreads', 'Độ trải'], ridge: ['Hills', 'Dãy đồi'], year: ['A year of days', 'Một năm từng ngày'], list: ['The largest', 'Lớn nhất'], table: ['Table', 'Bảng số'], pivot: ['Crosswise table', 'Bảng chéo'] }
