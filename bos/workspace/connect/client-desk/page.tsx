// origin: siso build. Client page: progress, what waits for the client, and the last things done, in plain words with our colours.
import { Check, ChevronRight, Clock, ExternalLink, Eye, RefreshCw, Settings, Sparkles } from 'lucide-react'
import { useBox, useHouse } from '../../src/base/box.ts'
import { Head, Tag } from '../../src/base/parts.tsx'
import { to, when, words } from '../../src/base/words.ts'
import { useOwn } from '../../src/own/ask.ts'
import { isOwner } from '../../src/base/line.ts'
import type { ClientDeskItem, ClientDeskStatus } from './client.ts'
import { clientDeskPhase, stageChoice, summarizeClientItems } from './view.ts'
import './page.css'

const useT = words(
  {
    title: 'Client page',
    sub: 'What is finished, what waits for the client, and what is underway.',
    loading: 'Checking the client page…',
    sUnconfigured: 'Not linked yet',
    hUnconfigured: 'No client page is linked yet',
    pUnconfigured: 'Link this business’s client page so everyone can see progress, what waits for them, and what finished recently.',
    sConnected: 'Live',
    sUnreachable: 'Not answering',
    hUnreachableSince: 'The client page has not answered since {when}',
    hUnreachablePlain: 'The client page is not answering right now',
    pUnreachable: 'Try checking again in a moment, or tell whoever looks after the server.',
    progressOf: '{done} of {total} finished',
    progressAllDone: 'Everything on the page is finished',
    progressNone: 'The client page is live and ready',
    waitingLine: '{n} waiting for an answer',
    activeLine: '{n} underway',
    answersLine: '{n} client answers recorded',
    openedLine: 'Last opened {when}',
    openPage: 'Open client page',
    openServices: 'Open Outside services',
    ownerOnly: 'Ask an owner to link the client page.',
    refresh: 'Refresh',
    tryAgain: 'Try again',
    waitsHead: 'Waiting on the client',
    activeHead: 'In progress',
    doneHead: 'Last things done',
    empty: 'Nothing has been added to the client page yet.',
    techTitle: 'For whoever looks after the server',
    techAddress: 'Client page address',
    techMode: 'Connection type',
    techError: 'Last error',
    techNotSet: 'Not set',
    techEnv: 'Set CLIENT_DESK_URL (and optional CLIENT_DESK_KEY) on the server, or add Client Desk page in Outside services.',
  },
  {
    title: 'Trang khách hàng',
    sub: 'Những mục đã xong, những việc đang chờ khách và những việc đang làm.',
    loading: 'Đang kiểm tra trang khách hàng…',
    sUnconfigured: 'Chưa liên kết',
    hUnconfigured: 'Chưa liên kết trang khách hàng',
    pUnconfigured: 'Liên kết trang khách hàng của doanh nghiệp để mọi người xem tiến độ, việc chờ khách và các mục vừa hoàn thành.',
    sConnected: 'Đang hoạt động',
    sUnreachable: 'Không phản hồi',
    hUnreachableSince: 'Trang khách hàng không phản hồi từ {when}',
    hUnreachablePlain: 'Trang khách hàng hiện không phản hồi',
    pUnreachable: 'Hãy thử kiểm tra lại sau ít phút, hoặc báo người phụ trách máy chủ.',
    progressOf: 'Đã xong {done} trên {total} mục',
    progressAllDone: 'Mọi mục trên trang đã hoàn thành',
    progressNone: 'Trang khách hàng đang hoạt động',
    waitingLine: '{n} mục đang chờ phản hồi',
    activeLine: '{n} mục đang thực hiện',
    answersLine: 'Đã ghi nhận {n} phản hồi của khách',
    openedLine: 'Mở lần cuối {when}',
    openPage: 'Mở trang khách',
    openServices: 'Mở Dịch vụ bên ngoài',
    ownerOnly: 'Nhờ chủ doanh nghiệp liên kết trang khách hàng.',
    refresh: 'Làm mới',
    tryAgain: 'Thử lại',
    waitsHead: 'Đang chờ khách hàng',
    activeHead: 'Đang thực hiện',
    doneHead: 'Các mục vừa hoàn thành',
    empty: 'Chưa có mục nào trên trang khách hàng.',
    techTitle: 'Dành cho người phụ trách máy chủ',
    techAddress: 'Địa chỉ trang khách',
    techMode: 'Kiểu kết nối',
    techError: 'Lỗi gần nhất',
    techNotSet: 'Chưa đặt',
    techEnv: 'Đặt CLIENT_DESK_URL (và CLIENT_DESK_KEY nếu cần) trên máy chủ, hoặc thêm Trang khách trong Dịch vụ bên ngoài.',
  },
)

function StageIcon({ stage }: { stage: string }) {
  const key = stage.trim().toLowerCase()
  if (key === 'done') return <Check className="ws-ccd-mark-icon" size={16} aria-hidden="true" />
  if (key === 'check') return <Eye className="ws-ccd-mark-icon" size={16} aria-hidden="true" />
  if (key === 'you') return <Clock className="ws-ccd-mark-icon" size={16} aria-hidden="true" />
  return <Sparkles className="ws-ccd-mark-icon" size={16} aria-hidden="true" />
}

function ItemList({ title, items }: { title: string; items: readonly ClientDeskItem[] }) {
  const { lang } = useHouse()
  if (!items.length) return null
  return (
    <section className="ws-ccd-section">
      <h3 className="ws-ccd-section-head">
        <span>{title}</span>
        <span className="ws-ccd-section-count">{items.length}</span>
      </h3>
      <ul className="ws-ccd-list">
        {items.map((item) => {
          const choice = stageChoice(item.stage, lang)
          return (
            <li key={item.id} className="ws-ccd-row">
              <span className="ws-ccd-mark" data-tone={choice.tone} aria-hidden="true">
                <StageIcon stage={item.stage} />
              </span>
              <div className="ws-ccd-item-body">
                <span className="ws-ccd-item-title">{item.title}</span>
                {item.note ? <span className="ws-ccd-item-note">{item.note}</span> : null}
              </div>
              <div className="ws-ccd-item-end">
                {item.updatedAt ? <time className="ws-ccd-time">{when(item.updatedAt)}</time> : null}
                <Tag choice={choice} dot />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function ClientDeskPanel() {
  const box = useBox()
  const t = useT()
  const owner = isOwner(box.one('person', box.me))
  const { said, wrong, again } = useOwn<ClientDeskStatus>('client-desk', '/status')

  const phase = clientDeskPhase(said, !!wrong)
  const summary = summarizeClientItems(said?.items)
  const pageTitle = said?.title || t.title

  const headline =
    phase === 'loading' ? t.loading
      : phase === 'unconfigured' ? t.hUnconfigured
        : phase === 'unreachable' ? (said?.unreachableSince ? t.hUnreachableSince.replace('{when}', when(said.unreachableSince)) : t.hUnreachablePlain)
          : summary.total > 0
            ? (summary.done === summary.total ? t.progressAllDone : t.progressOf.replace('{done}', String(summary.done)).replace('{total}', String(summary.total)))
            : typeof said?.answerCount === 'number'
              ? t.answersLine.replace('{n}', String(said.answerCount))
              : t.progressNone

  const stateName =
    phase === 'loading' ? t.loading
      : phase === 'unconfigured' ? t.sUnconfigured
        : phase === 'connected' ? t.sConnected
          : t.sUnreachable

  return (
    <div className="ws-sheet ws-ccd">
      <Head title={pageTitle} line={t.sub} />
      <div className="ws-ccd-wrap">
        <section className="ws-ccd-hero">
          <span className="ws-ccd-state">
            <i className="ws-ccd-dot" data-tone={phase === 'connected' ? 'ok' : phase === 'unreachable' ? 'crit' : 'neutral'} aria-hidden="true" />
            {stateName}
          </span>
          <h2 className="ws-ccd-headline">{headline}</h2>

          {phase === 'connected' && summary.total > 0 ? (
            <div className="ws-ccd-progress">
              <progress className="ws-ccd-bar" value={summary.done} max={summary.total} aria-label={headline} />
              <div className="ws-ccd-counts">
                {summary.waiting.length ? <span><strong className="ws-ccd-count-num">{summary.waiting.length}</strong> {t.waitingLine.replace('{n}', '').trim()}</span> : null}
                {summary.active.length ? <span><strong className="ws-ccd-count-num">{summary.active.length}</strong> {t.activeLine.replace('{n}', '').trim()}</span> : null}
                {typeof said?.answerCount === 'number' ? <span>{t.answersLine.replace('{n}', String(said.answerCount))}</span> : null}
              </div>
            </div>
          ) : null}

          {phase === 'connected' && summary.total === 0 && typeof said?.openedAt === 'number' ? (
            <p className="ws-ccd-lead">{t.openedLine.replace('{when}', when(said.openedAt))}</p>
          ) : null}

          {phase === 'unconfigured' ? <p className="ws-ccd-lead">{t.pUnconfigured}</p> : null}
          {phase === 'unreachable' ? <p className="ws-ccd-lead">{t.pUnreachable}</p> : null}

          {phase === 'connected' ? (
            <div className="ws-ccd-acts">
              {said?.openUrl ? (
                <a className="ws-do" href={said.openUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} aria-hidden="true" />
                  <span>{t.openPage}</span>
                </a>
              ) : null}
              <button type="button" className="ws-do" data-quiet={said?.openUrl ? '' : undefined} onClick={again}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>{t.refresh}</span>
              </button>
            </div>
          ) : null}

          {phase === 'unconfigured' ? (
            <div className="ws-ccd-acts">
              {owner ? (
                <a className="ws-do" href={to('settings', 'services')}>
                  <Settings size={16} aria-hidden="true" />
                  <span>{t.openServices}</span>
                </a>
              ) : (
                <span className="ws-ccd-lead">{t.ownerOnly}</span>
              )}
            </div>
          ) : null}

          {phase === 'unreachable' ? (
            <div className="ws-ccd-acts">
              <button type="button" className="ws-do" onClick={again}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>{t.tryAgain}</span>
              </button>
            </div>
          ) : null}
        </section>

        {phase === 'connected' && summary.total > 0 ? (
          <>
            <ItemList title={t.waitsHead} items={summary.waiting} />
            <ItemList title={t.activeHead} items={summary.active} />
            <ItemList title={t.doneHead} items={summary.finished} />
          </>
        ) : phase === 'connected' && said?.mode === 'feed' ? (
          <p className="ws-ccd-empty">{t.empty}</p>
        ) : null}

        <details className="ws-ccd-tech">
          <summary className="ws-ccd-tech-sum">
            <ChevronRight className="ws-ccd-tech-chev" size={16} aria-hidden="true" />
            <span>{t.techTitle}</span>
          </summary>
          <div className="ws-ccd-tech-body">
            <dl className="ws-ccd-tech-list">
              <div className="ws-ccd-tech-row">
                <dt className="ws-ccd-tech-key">{t.techAddress}</dt>
                <dd className="ws-ccd-tech-val"><code className="ws-ccd-tech-code">{said?.openUrl ?? t.techNotSet}</code></dd>
              </div>
              {said?.mode ? (
                <div className="ws-ccd-tech-row">
                  <dt className="ws-ccd-tech-key">{t.techMode}</dt>
                  <dd className="ws-ccd-tech-val"><code className="ws-ccd-tech-code">{said.mode}</code></dd>
                </div>
              ) : null}
              {wrong?.message || said?.error ? (
                <div className="ws-ccd-tech-row">
                  <dt className="ws-ccd-tech-key">{t.techError}</dt>
                  <dd className="ws-ccd-tech-val"><code className="ws-ccd-tech-code">{wrong?.message || said?.error}</code></dd>
                </div>
              ) : null}
            </dl>
            <p className="ws-ccd-tech-hint">{t.techEnv}</p>
            <a className="ws-ccd-link" href={to('settings', 'services')}>
              <Settings className="ws-ccd-link-icon" size={16} aria-hidden="true" />
              <span>{t.openServices}</span>
            </a>
          </div>
        </details>
      </div>
    </div>
  )
}
