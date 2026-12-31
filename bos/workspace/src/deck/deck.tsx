// uihub: agency-os Friday cards
// origin: own build. Three doors every Friday. Turn them over, hire one, and next Friday it says what it did.
import { use, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ClockContext, Confetti, useBrief, useNow } from '@siso-blocks/bos'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useHeard, useHouse } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { count, to, when, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { HelperCard } from './card.tsx'
import { choose, deal, letGo, mayPick } from './deal.ts'

const useT = words(
  {
    title: 'Friday cards', intro: 'Each week, turn on one card to automate a recurring task — pause or edit it anytime in Automations.', limited: 'Each week, an owner can turn on one automation from these cards.',
    latest: 'Last run', done: 'Completed', running: 'Running', waiting: 'Waiting', failed: 'Failed', stopped: 'Stopped', first: 'Waiting for the first trigger',
    turn: 'Turn them over to preview each rule.', open: 'Turn over card', hire: 'Turn on', skip: 'Skip this week', crew: 'Your crew', owner: 'Turn over a card to preview the rule. Only owners can turn it on.',
    undo: 'Undo', paused: 'Paused', rest: 'Pause', next: 'Next cards', report: 'Turned on last week', idle: 'This rule hasn’t run yet.', empty: 'No more automations ready this week.', skipped: 'Skipped this week.',
    when: 'When', does: 'Does', manage: 'Open rule in Automations', all: 'See all {n} automations', active: 'Active', table: 'On the table today', future: 'Coming on a future Friday', setup: 'Needs setup', removed: 'Removed',
  },
  {
    title: 'Thẻ thứ Sáu', intro: 'Mỗi tuần, chọn một thẻ để bật quy tắc tự động rồi tạm dừng hoặc chỉnh sửa bất cứ lúc nào trong mục Tự động hoá.', limited: 'Mỗi tuần, chủ doanh nghiệp có thể chọn một thẻ để bật quy tắc tự động.',
    latest: 'Lần chạy gần nhất', done: 'Đã xong', running: 'Đang chạy', waiting: 'Đang chờ', failed: 'Thất bại', stopped: 'Đã dừng', first: 'Đang chờ kích hoạt lần đầu',
    turn: 'Lật thẻ để xem từng quy tắc hoạt động thế nào.', open: 'Lật thẻ', hire: 'Bật', skip: 'Bỏ qua tuần này', crew: 'Đội của bạn', owner: 'Lật thẻ để xem trước. Chỉ chủ doanh nghiệp mới có thể bật quy tắc.',
    undo: 'Hoàn tác', paused: 'Đã tạm dừng', rest: 'Tạm dừng', next: 'Lần chia tới', report: 'Đã bật tuần trước', idle: 'Quy tắc này chưa chạy lần nào.', empty: 'Tuần này không còn quy tắc nào để bật.', skipped: 'Đã bỏ qua tuần này.',
    when: 'Khi', does: 'Thì', manage: 'Mở quy tắc trong mục Tự động hoá', all: 'Xem cả {n} quy tắc tự động', active: 'Đang bật', table: 'Trên bàn hôm nay', future: 'Vào một thứ Sáu sau này', setup: 'Cần thiết lập', removed: 'Đã xoá',
  },
)
type CrewMember = ReturnType<typeof deal>['crew'][number]
function Activity({ card }: { card: CrewMember }) {
  const t = useT(), { lang } = useHouse(), { latest } = card
  if (!latest) return <small>{card.rule.on ? t.first : t.idle}</small>
  return <small className="fd-activity">{t.latest} · {when(latest.at, lang)} · {t[latest.state]}{card.runs ? ` · ${count(card.runs, card.did, lang)}` : ''}</small>
}
function Preview({ card }: { card: { when: string; does: string } }) {
  const t = useT()
  return <dl className="fd-preview"><dt>{t.when}</dt><dd>{card.when}</dd><dt>{t.does}</dt><dd>{card.does}</dd></dl>
}
/** The card that is hired glides from the table to its place. Where a browser cannot, it simply stands there. */
function glide(card: Element | null | undefined, change: () => void) {
  if (!(card instanceof HTMLElement) || !document.startViewTransition || (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true)) return change()
  card.style.viewTransitionName = 'fd-hired'
  document.startViewTransition(() => { card.style.viewTransitionName = ''; flushSync(change) })
}
/** On a phone the third card is hired far down the table: the page goes back up to where it now stands. */
const intoSight = (it: HTMLElement | null) => { it?.scrollIntoView?.({ block: 'nearest' }) }

export default function Deck() {
  const box = useBox(), house = useHouse(), has = useHas(), { lang } = house, t = useT(), clock = use(ClockContext), tick = useNow(60000), revision = useHeard(), table = useRef<HTMLOListElement>(null)
  const { week, cards, decision, chosen, others, report, catalogue } = useMemo(() => deal(box, clock?.now() ?? Date.now(), lang), [box, clock, tick, lang, revision])
  const [turned, turn] = useState<string[]>([]), [edit, remember] = useBrief<string | null>(null, 8000)
  /** With Automations switched off the card stays and leads nowhere. */
  const door = (id: string) => has('rules') ? to('rules', id) : undefined
  const owner = mayPick(box), undo = edit && box.changes.at(-1)?.id === edit && box.canUndo
  const take = (id?: string) => glide(id ? table.current?.querySelector(`[data-seat="${id}"] .fd-card`) : null, () => { if (choose(box, Date.now(), lang, week.id, id)) remember(box.changes.at(-1)?.id ?? null) })
  const next = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: house.zone || undefined, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(week.next)
  const back = undo ? <button type="button" className="fd-quiet" onClick={() => { if (box.changes.at(-1)?.id === edit) box.undo(); remember(null) }}>{t.undo}</button> : null
  return <div className="ws-sheet fd-page">
    <Head title={t.title} />
    <p className="fd-intro">{owner && has('rules') ? t.intro : t.limited}</p>
    {report && !decision && owner ? <section className="fd-report">
      <a href={door(report.rule.id)}><HelperCard id={report.id} name={report.name} /></a>
      <div><small>{t.report}</small><h2>{report.before ? `${report.name}: ${count(report.before, report.did, lang)}` : report.name}</h2>
        <Preview card={report} />
        {report.before ? null : <Activity card={report} />}
      </div>
      {!report.before && report.rule.on ? <button type="button" className="fd-quiet" onClick={() => { letGo(box, report.rule); remember(box.changes.at(-1)?.id ?? null) }}>{t.rest}</button> : !report.rule.on ? back ?? <small>{t.paused}</small> : null}
    </section> : null}
    {decision ? <section className="fd-hired" aria-live="polite" ref={edit ? intoSight : undefined}>
      {chosen ? <><span className="fd-hired-card"><HelperCard id={chosen.id} name={chosen.name} self />{edit ? <Confetti pieces={70} /> : null}</span>
        <h2>{chosen.name} · {chosen.rule.on ? t.active : t.paused}</h2>
        <Preview card={chosen} />
        {owner ? <Activity card={chosen} /> : null}
        {has('rules') ? <a href={to('rules', chosen.rule.id)}>{t.manage}</a> : null}</> : <h2>{t.skipped}</h2>}
      {back}<small>{t.next}: {next}</small>
    </section> : cards.length ? <section className="fd-table">
      <p className="fd-lead">{owner ? t.turn : t.owner}</p>
      <ol className="fd-deal" ref={table} data-many={cards.length}>{cards.map((card, i) => {
        const key = week.id + card.id, up = turned.includes(key)
        return <li key={key} data-seat={card.id} data-up={up || undefined}>
          <button type="button" className="fd-seat" aria-label={up ? card.name : `${t.open} ${i + 1}`} aria-pressed={up} disabled={up} onClick={() => turn((old) => [...old, key])}><HelperCard id={card.id} name={card.name} closed={!up} self={up && turned.at(-1) === key} /></button>
          {up ? <div className="fd-says"><Preview card={card} /><small>{card.why}</small>{owner ? <Button onClick={() => take(card.id)}>{t.hire} {card.name}</Button> : null}</div> : null}
        </li>
      })}</ol>
      {owner ? <button type="button" className="fd-quiet" onClick={() => take()}>{t.skip}</button> : null}
    </section> : <p className="fd-lead">{t.empty}</p>}
    <section className="fd-crew"><header><h2>{t.crew}</h2></header>
      {others.length ? <ul className="fd-team">
        {others.map((one) => <li key={one.rule.id} data-off={!one.rule.on || undefined}><a href={door(one.rule.id)}><HelperCard id={one.id} name={one.name} finish={owner ? one.finish : 'plain'} line={!one.rule.on ? t.paused : owner ? count(one.runs, one.did, lang) : undefined} /></a></li>)}
      </ul> : null}
      <details className="fd-all">
        <summary>{t.all.replace('{n}', String(catalogue.length))}</summary>
        <ul>{catalogue.map(card => <li key={card.id}>
          <HelperCard id={card.id} name={card.name} />
          <div><h3>{card.rule && has('rules') ? <a href={door(card.rule.id)}>{card.name}</a> : card.name}</h3>
            <span data-status={card.status}>{t[card.status]}</span>
            <Preview card={card} />
          </div>
        </li>)}</ul>
      </details>
    </section>
  </div>
}
