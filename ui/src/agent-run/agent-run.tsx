// uihub: easyui:ai-agent-activity
// One line per step of an agent's run (read the stock, price the order, write the draft), rebuilt on the --sys roles
// from EasyUI's AI Agent Activity (MIT; the hub holds its shot, not its code): a status mark per step on one rail, how
// long it took, and the step opens in place to show what went in and what came out. The run's state sits above it
// (Đang chạy, Xong, Lỗi with Thử lại) with Mở hết / Thu hết. A failed step opens by itself and says why. Only the
// running step moves (a turning mark), and not under reduced motion.
import { getLocale, intlLocale } from '../i18n/i18n.ts'
import { useState, type ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { Check, ChevronDown, Circle, LoaderCircle, Minus, RotateCcw, X } from 'lucide-react'
import { StatusBadge, type Tone } from '../status-badge/status-badge.tsx'
import './agent-run.css'

export type RunStepStatus = 'done' | 'running' | 'failed' | 'waiting' | 'skipped'

export interface RunStep {
  id: string
  /** What the step does, as a verb: "Đọc tồn kho 3 cửa hàng". */
  title: string
  /** One line under the title. */
  detail?: string
  status: RunStepStatus
  /** How long it took, in milliseconds. */
  ms?: number
  /** What went in (shown as written, monospace when it is a string). */
  input?: ReactNode
  /** What came out. */
  output?: ReactNode
  /** Why it failed, in the server's or the tool's words. */
  error?: string
}

export interface AgentRunProps {
  steps: RunStep[]
  /** The run's name: "Chuẩn bị đơn đặt hàng NCC". */
  title?: string
  /** loading: the run is being read (rows at real size). */
  loading?: boolean
  /** Restart the run from its failed step. */
  onRetry?: () => void
  /** Shown when there are no steps yet. */
  emptyText?: string
  className?: string
}

const STATUS_WORD: Record<RunStepStatus, string> = { get done() { return kitT('run.doneLower') }, get running() { return kitT('run.runningLower') }, get failed() { return kitT('run.failedLower') }, get waiting() { return kitT('run.waitingLower') }, get skipped() { return kitT('run.skippedLower') } }

/** "42 ms", "1,2 s", "2 phút 05 s". */
export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toLocaleString(intlLocale(getLocale()), { maximumFractionDigits: 1 })} s`
  const minutes = Math.floor(ms / 60_000)
  return kitT('run.duration', { minutes, seconds: String(Math.round((ms % 60_000) / 1000)).padStart(2, '0') })
}

function runState(steps: RunStep[]): { tone: Tone; word: string } {
  if (steps.some((s) => s.status === 'failed')) return { tone: 'crit', word: kitT('run.error') }
  if (steps.some((s) => s.status === 'running')) return { tone: 'live', word: kitT('run.running') }
  if (steps.length && steps.every((s) => s.status === 'done' || s.status === 'skipped')) return { tone: 'ok', word: kitT('run.done') }
  return { tone: 'quiet', word: kitT('run.waiting') }
}

function Mark({ status }: { status: RunStepStatus }) {
  const icon = status === 'done' ? <Check size={13} strokeWidth={2.25} />
    : status === 'running' ? <LoaderCircle size={14} strokeWidth={2} className="ar-spin" />
    : status === 'failed' ? <X size={13} strokeWidth={2.25} />
    : status === 'skipped' ? <Minus size={13} strokeWidth={2.25} />
    : <Circle size={9} strokeWidth={2.5} />
  return <span className="ar-mark" data-status={status} aria-hidden="true">{icon}</span>
}

const Block = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="ar-block">
    <p className="ar-block-label">{label}</p>
    {typeof children === 'string' ? <pre className="ar-pre">{children}</pre> : <div className="ar-pre">{children}</div>}
  </div>
)

export function AgentRun({ steps, title = kitT('run.steps'), loading, onRetry, emptyText = kitT('run.empty'), className }: AgentRunProps) {
  const t = useKitT()
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(steps.filter((s) => s.status === 'failed').map((s) => s.id)))
  const openable = steps.filter((s) => s.input != null || s.output != null || s.error)
  const state = runState(steps)
  const done = steps.filter((s) => s.status === 'done').length
  const total = steps.reduce((sum, s) => sum + (s.ms ?? 0), 0)
  const toggle = (id: string) => setOpen((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  return (
    <section className={['ar', className].filter(Boolean).join(' ')} aria-label={title} aria-busy={loading || undefined}>
      <header className="ar-head">
        <span className="ar-title">{title}</span>
        {!loading && steps.length ? <StatusBadge tone={state.tone}>{state.word}</StatusBadge> : null}
        {!loading && steps.length ? <span className="ar-count">{done}/{t('run.count', { count: steps.length })}{total ? ` · ${formatMs(total)}` : ''}</span> : null}
        <span className="ar-tools">
          {openable.length > 1 ? (
            <>
              <button type="button" className="ar-link" onClick={() => setOpen(new Set(openable.map((s) => s.id)))}>{t('run.expand')}</button>
              <button type="button" className="ar-link" onClick={() => setOpen(new Set())}>{t('run.collapse')}</button>
            </>
          ) : null}
          {state.tone === 'crit' && onRetry ? (
            <button type="button" className="ar-link" onClick={onRetry}><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />{t('table.retry')}</button>
          ) : null}
        </span>
      </header>

      {loading ? (
        <ol className="ar-list">
          {[0, 1, 2].map((n) => <li key={n} className="ar-step ar-skeleton"><span /><span /></li>)}
        </ol>
      ) : !steps.length ? (
        <p className="ar-empty">{emptyText}</p>
      ) : (
        <ol className="ar-list">
          {steps.map((step) => {
            const canOpen = step.input != null || step.output != null || Boolean(step.error)
            const isOpen = canOpen && open.has(step.id)
            const body = `ar-${step.id}`
            const row = (
              <>
                <span className="ar-copy">
                  <span className="ar-step-title">{step.title}<span className="sr-only">, {STATUS_WORD[step.status]}</span></span>
                  {step.detail ? <span className="ar-detail">{step.detail}</span> : null}
                </span>
                <span className="ar-meta">
                  {step.ms != null ? <span>{formatMs(step.ms)}</span> : step.status === 'running' ? <span>…</span> : null}
                  {canOpen ? <ChevronDown size={15} strokeWidth={1.75} className="ar-chevron" aria-hidden="true" /> : null}
                </span>
              </>
            )
            return (
              <li key={step.id} className="ar-step" data-status={step.status} data-open={isOpen || undefined}>
                <Mark status={step.status} />
                <div className="ar-main">
                  {canOpen ? (
                    <button type="button" className="ar-row" aria-expanded={isOpen} aria-controls={body} onClick={() => toggle(step.id)}>{row}</button>
                  ) : <div className="ar-row">{row}</div>}
                  {isOpen ? (
                    <div id={body} className="ar-body">
                      {step.error ? <p className="ar-error" role="alert">{step.error}</p> : null}
                      {step.input != null ? <Block label={t('run.input')}>{step.input}</Block> : null}
                      {step.output != null ? <Block label={t('common.results')}>{step.output}</Block> : null}
                    </div>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
