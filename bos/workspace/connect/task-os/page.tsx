// origin: siso build. Task board page: this house's tasks only, late work first, grouped by plain state, with closed server notes.
import { useState } from 'react'
import { ChevronRight, ExternalLink, RefreshCw, Settings } from 'lucide-react'
import { Who } from '../../src/agents/api.ts'
import { useAll, useBox, useHouse, useMe } from '../../src/base/box.ts'
import { Head, Tag } from '../../src/base/parts.tsx'
import { promised, to, when, words } from '../../src/base/words.ts'
import { useOwn } from '../../src/own/ask.ts'
import { isOwner } from '../../src/base/line.ts'
import type { TaskOsItem, TaskOsStatus } from './client.ts'
import { dueOffsetDays, isTaskLate, organizeTasks, priorityChoice, taskOsPhase, taskStateChoice } from './view.ts'
import './page.css'

const useT = words(
  {
    title: 'Task board',
    onlyHouseNamed: 'Only {house}’s tasks appear here.',
    onlyHousePlain: 'Only this house’s tasks appear here.',
    loading: 'Checking the task board…',
    sUnconfigured: 'Not linked yet',
    hUnconfigured: 'No task board is linked yet',
    pUnconfigured: 'Link this house’s task board in Outside services so you can see late work and what comes next.',
    sConnected: 'Connected',
    sUnreachable: 'Not answering',
    hUnreachableSince: 'The task board has not answered since {when}',
    hUnreachablePlain: 'The task board is not answering right now',
    pUnreachable: 'Try checking again in a moment, or tell whoever looks after the server.',
    openCount: '{n} open',
    lateCount: '{n} late',
    allClear: 'Nothing open right now',
    summaryFallback: 'Open work from task board',
    doneWeek: '{n} finished this week',
    mine: 'My tasks',
    wholeHouse: 'Whole house',
    lateHead: 'Late',
    daysLate: '{n} days late',
    oneDayLate: '1 day late',
    openBoard: 'Open full board',
    openServices: 'Open Outside services',
    ownerOnly: 'Ask an owner to link the task board.',
    refresh: 'Refresh',
    tryAgain: 'Try again',
    empty: 'No open tasks right now.',
    techTitle: 'For whoever looks after the server',
    techAddress: 'Task board address',
    techHouse: 'House ID',
    techMode: 'Connection type',
    techError: 'Last error',
    techNotSet: 'Not set',
    techEnv: 'Set TASK_OS_URL and TASK_OS_HOUSE (and optional TASK_OS_TOKEN or TASK_OS_PAGE_URL) on the server, or add Task OS in Outside services.',
  },
  {
    title: 'Bảng việc',
    onlyHouseNamed: 'Chỉ các việc của {house} hiện ở đây.',
    onlyHousePlain: 'Chỉ các việc của nhà này hiện ở đây.',
    loading: 'Đang kiểm tra bảng việc…',
    sUnconfigured: 'Chưa liên kết',
    hUnconfigured: 'Chưa liên kết bảng việc',
    pUnconfigured: 'Liên kết bảng việc của nhà này trong Dịch vụ bên ngoài để theo dõi việc trễ và việc sắp tới.',
    sConnected: 'Đã kết nối',
    sUnreachable: 'Không phản hồi',
    hUnreachableSince: 'Bảng việc không phản hồi từ {when}',
    hUnreachablePlain: 'Bảng việc hiện không phản hồi',
    pUnreachable: 'Hãy thử kiểm tra lại sau ít phút, hoặc báo người phụ trách máy chủ.',
    openCount: '{n} việc đang mở',
    lateCount: '{n} việc trễ',
    allClear: 'Hiện không có việc mở nào',
    summaryFallback: 'Tóm tắt công việc từ bảng việc',
    doneWeek: '{n} việc xong tuần này',
    mine: 'Việc của tôi',
    wholeHouse: 'Cả nhà',
    lateHead: 'Quá hạn',
    daysLate: 'Trễ {n} ngày',
    oneDayLate: 'Trễ 1 ngày',
    openBoard: 'Mở toàn bộ bảng việc',
    openServices: 'Mở Dịch vụ bên ngoài',
    ownerOnly: 'Nhờ chủ doanh nghiệp liên kết bảng việc.',
    refresh: 'Làm mới',
    tryAgain: 'Thử lại',
    empty: 'Hiện không có việc mở nào.',
    techTitle: 'Dành cho người phụ trách máy chủ',
    techAddress: 'Địa chỉ bảng việc',
    techHouse: 'Mã nhà',
    techMode: 'Kiểu kết nối',
    techError: 'Lỗi gần nhất',
    techNotSet: 'Chưa đặt',
    techEnv: 'Đặt TASK_OS_URL và TASK_OS_HOUSE (và TASK_OS_TOKEN hoặc TASK_OS_PAGE_URL nếu cần) trên máy chủ, hoặc thêm Task OS trong Dịch vụ bên ngoài.',
  },
)

/** `faces`: whose each one is. Left out while the list is yours alone, where every line would say your own name. */
function TaskRows({ items, showState, faces }: { items: readonly TaskOsItem[]; showState?: boolean; faces?: boolean }) {
  const { lang } = useHouse()
  const people = useAll('person')
  const t = useT()
  return (
    <ul className="ws-cto-list">
      {items.map((item) => {
        const late = isTaskLate(item)
        const stateChoice = taskStateChoice(item.state, lang)
        const pri = priorityChoice(item.priority, lang), urgent = pri && (pri.id === 'p0' || pri.id === 'p1') ? pri : undefined
        const off = dueOffsetDays(item.due)
        const dueText =
          off !== null && off < 0
            ? (off === -1 ? t.oneDayLate : t.daysLate.replace('{n}', String(Math.abs(off))))
            : item.due ? promised(item.due) : ''
        const note = item.yours || item.why || ''
        const who = faces ? item.who : undefined, person = who ? people.find((one) => one.name === who || one.id === who) : undefined
        return (
          <li key={item.id} className="ws-cto-row">
            <i className="ws-cto-row-dot" data-tone={late ? 'crit' : stateChoice.tone} aria-hidden="true" />
            <div className="ws-cto-item-body">
              <span className="ws-cto-item-title">{item.title}</span>
              {note ? <span className="ws-cto-item-sub">{note}</span> : null}
              {urgent || showState ? <span className="ws-cto-tags">{showState ? <Tag choice={stateChoice} dot /> : null}{urgent ? <Tag choice={urgent} /> : null}</span> : null}
            </div>
            <div className="ws-cto-item-end">
              {dueText ? <time className="ws-cto-due" data-late={late || undefined}>{dueText}</time> : null}
              {who ? <span className="ws-cto-who">{person ? <Who person={person} size={24} /> : null}{who}</span> : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function TaskOsPanel() {
  const box = useBox()
  const { lang } = useHouse()
  const me = useMe()
  const t = useT()
  const owner = isOwner(box.one('person', box.me))
  const { said, wrong, again } = useOwn<TaskOsStatus>('task-os', '/status')
  const [scope, setScope] = useState<'mine' | 'all'>('mine')

  const phase = taskOsPhase(said, !!wrong)
  const organized = organizeTasks(said?.items, me, scope)
  const activeScope: 'mine' | 'all' = organized.mineCount > 0 ? scope : 'all'
  const visibleTotal = organized.late.length + organized.groups.reduce((sum, one) => sum + one.items.length, 0)
  const hasUnparsedSummary = visibleTotal === 0 && !!said?.summary?.trim() && !/^nothing\b/i.test(said.summary.trim())
  const scopeLine = said?.houseName ? t.onlyHouseNamed.replace('{house}', said.houseName) : t.onlyHousePlain

  const stateName =
    phase === 'loading' ? t.loading
      : phase === 'unconfigured' ? t.sUnconfigured
        : phase === 'connected' ? t.sConnected
          : t.sUnreachable

  return (
    <div className="ws-sheet ws-cto">
      <Head title={t.title} line={scopeLine} />
      <div className="ws-cto-wrap">
        <section className="ws-cto-hero" data-on={phase === 'connected' || undefined}>
          <span className="ws-cto-state">
            <i className="ws-cto-dot" data-tone={phase === 'connected' ? 'ok' : phase === 'unreachable' ? 'crit' : 'neutral'} aria-hidden="true" />
            {stateName}
            {phase === 'connected' ? <button type="button" className="ws-quiet" onClick={again}><RefreshCw aria-hidden="true" />{t.refresh}</button> : null}
          </span>

          {phase === 'connected' ? (
            <h2 className="ws-cto-headline">
              {visibleTotal === 0 ? (
                hasUnparsedSummary ? t.summaryFallback : t.allClear
              ) : organized.late.length > 0 ? (
                <>
                  <span className="ws-cto-late-num">{t.lateCount.replace('{n}', String(organized.late.length))}</span>
                  {' · '}
                  {t.openCount.replace('{n}', String(visibleTotal))}
                </>
              ) : (
                t.openCount.replace('{n}', String(visibleTotal))
              )}
            </h2>
          ) : (
            <h2 className="ws-cto-headline">
              {phase === 'loading'
                ? t.loading
                : phase === 'unconfigured'
                  ? t.hUnconfigured
                  : said?.unreachableSince
                    ? t.hUnreachableSince.replace('{when}', when(said.unreachableSince))
                    : t.hUnreachablePlain}
            </h2>
          )}

          {phase === 'connected' && typeof said?.doneThisWeek === 'number' ? (
            <p className="ws-cto-lead">{t.doneWeek.replace('{n}', String(said.doneThisWeek))}</p>
          ) : null}
          {phase === 'unconfigured' ? <p className="ws-cto-lead">{t.pUnconfigured}</p> : null}
          {phase === 'unreachable' ? <p className="ws-cto-lead">{t.pUnreachable}</p> : null}

          {phase === 'connected' ? (
            <div className="ws-cto-bar">
              {said?.pageUrl ? (
                <a className="ws-do" href={said.pageUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} aria-hidden="true" />
                  <span>{t.openBoard}</span>
                </a>
              ) : null}
              {organized.mineCount > 0 && organized.allCount > organized.mineCount ? (
                <div className="ws-two" role="group" aria-label={t.title}>
                  <button type="button" aria-pressed={activeScope === 'mine'} onClick={() => setScope('mine')}>
                    {t.mine} ({organized.mineCount})
                  </button>
                  <button type="button" aria-pressed={activeScope === 'all'} onClick={() => setScope('all')}>
                    {t.wholeHouse} ({organized.allCount})
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {phase === 'unconfigured' ? (
            <div className="ws-cto-acts">
              {owner ? (
                <a className="ws-do" href={to('settings', 'services')}>
                  <Settings size={16} aria-hidden="true" />
                  <span>{t.openServices}</span>
                </a>
              ) : (
                <span className="ws-cto-lead">{t.ownerOnly}</span>
              )}
            </div>
          ) : null}

          {phase === 'unreachable' ? (
            <div className="ws-cto-acts">
              <button type="button" className="ws-do" onClick={again}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>{t.tryAgain}</span>
              </button>
            </div>
          ) : null}
        </section>

        {phase === 'connected' && organized.late.length > 0 ? (
          <section className="ws-cto-section">
            <h3 className="ws-cto-section-head" data-late="">
              <span>{t.lateHead}</span>
              <span className="ws-cto-section-count">{organized.late.length}</span>
            </h3>
            <TaskRows items={organized.late} showState faces={activeScope === 'all'} />
          </section>
        ) : null}

        {phase === 'connected' && organized.groups.map((group) => {
          const choice = taskStateChoice(group.state, lang)
          return (
            <section key={group.state} className="ws-cto-section">
              <h3 className="ws-cto-section-head">
                <span>{choice.label}</span>
                <span className="ws-cto-section-count">{group.items.length}</span>
              </h3>
              <TaskRows items={group.items} faces={activeScope === 'all'} />
            </section>
          )
        })}

        {phase === 'connected' && visibleTotal === 0 ? (
          said?.summary ? <pre className="ws-cto-summary">{said.summary}</pre> : <p className="ws-cto-empty">{t.empty}</p>
        ) : null}

        <details className="ws-cto-tech">
          <summary className="ws-cto-tech-sum">
            <ChevronRight className="ws-cto-tech-chev" size={16} aria-hidden="true" />
            <span>{t.techTitle}</span>
          </summary>
          <div className="ws-cto-tech-body">
            <dl className="ws-cto-tech-list">
              <div className="ws-cto-tech-row">
                <dt className="ws-cto-tech-key">{t.techAddress}</dt>
                <dd className="ws-cto-tech-val"><code className="ws-cto-tech-code">{said?.address ?? said?.pageUrl ?? t.techNotSet}</code></dd>
              </div>
              <div className="ws-cto-tech-row">
                <dt className="ws-cto-tech-key">{t.techHouse}</dt>
                <dd className="ws-cto-tech-val"><code className="ws-cto-tech-code">{said?.houseId ?? t.techNotSet}</code></dd>
              </div>
              {said?.mode ? (
                <div className="ws-cto-tech-row">
                  <dt className="ws-cto-tech-key">{t.techMode}</dt>
                  <dd className="ws-cto-tech-val"><code className="ws-cto-tech-code">{said.mode}</code></dd>
                </div>
              ) : null}
              {wrong?.message || said?.error ? (
                <div className="ws-cto-tech-row">
                  <dt className="ws-cto-tech-key">{t.techError}</dt>
                  <dd className="ws-cto-tech-val"><code className="ws-cto-tech-code">{wrong?.message || said?.error}</code></dd>
                </div>
              ) : null}
            </dl>
            <p className="ws-cto-tech-hint">{t.techEnv}</p>
            <a className="ws-cto-link" href={to('settings', 'services')}>
              <Settings className="ws-cto-link-icon" size={16} aria-hidden="true" />
              <span>{t.openServices}</span>
            </a>
          </div>
        </details>
      </div>
    </div>
  )
}
