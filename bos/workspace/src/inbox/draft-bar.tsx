// origin: siso build. Unified, calm assistant bar above the inbox composer:
// 1. Prepares a grounded draft reply from real stock, selling price, and public handbook/help pages with sources shown.
//    Human reads, edits, and sends — never auto-sends. Works locally with zero technical wording when no AI key is set.
// 2. When the chat mentions products, shows a one-tap link into the app's own sales form (`orders/chat/<threadId>`)
//    with matched vs doubtful item count.
import { useMemo, useState } from 'react'
import { AlertTriangle, Check, FileText, Package, ShieldAlert, ShoppingBag, Sparkles, Tag, X } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Thread, Turn } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { piecesOf, wordsSince } from '../chatorder/propose.ts'
import { useGoods } from '../till/use.ts'
import { ACTION_LABELS, ESCALATION_LABELS, LANE_LABELS, routeThread } from './agent-router.ts'
import { prepareReplyDraft, type DraftReply } from './draft-reply.ts'

const useT = words(
  {
    draft: 'Draft reply',
    redraft: 'Redraft',
    busy: 'Drafting…',
    use: 'Use draft',
    order: 'Draft order',
    doubt: '{n} to check',
    sources: 'Sources',
    unknown: 'Not sure yet — ask before answering.',
    blocked: 'Kept internal info and extra discounts out.',
    close: 'Hide draft',
    failed: 'Could not prepare a draft right now.',
    product: 'Product',
    help: 'Help',
    doc: 'Handbook',
    route: 'Routing',
  },
  {
    draft: 'Soạn nháp',
    redraft: 'Soạn lại',
    busy: 'Đang soạn…',
    use: 'Dùng nháp',
    order: 'Tạo đơn nháp',
    doubt: '{n} món cần kiểm tra',
    sources: 'Nguồn',
    unknown: 'Chưa đủ thông tin — nên hỏi lại khách trước khi trả lời.',
    blocked: 'Đã chặn yêu cầu giảm giá ngoài quy định hoặc hỏi thông tin nội bộ.',
    close: 'Đóng nháp',
    failed: 'Chưa soạn được nháp lúc này.',
    product: 'Sản phẩm',
    help: 'Trợ giúp',
    doc: 'Sổ tay',
    route: 'Phân luồng',
  },
)

export function DraftBar({
  thread,
  turns,
  hasOrders,
  onUse,
}: {
  thread: Thread
  turns: readonly Turn[]
  hasOrders: boolean
  onUse: (text: string) => void
}) {
  const box = useBox(), t = useT(), house = useHouse(), goods = useGoods(), orders = useAll('order')
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState<DraftReply | null>(null)
  const [error, setError] = useState(false)

  // Reset prepared draft when switching conversations.
  const [forThread, setForThread] = useState(thread.id)
  if (forThread !== thread.id) {
    setForThread(thread.id)
    setReply(null)
    setError(false)
    setBusy(false)
  }

  const orderHint = useMemo(() => {
    if (!hasOrders) return null
    const text = wordsSince(thread, turns, orders)
    if (!text.trim()) return null
    const pieces = piecesOf(box, thread, text, goods)
    const things = pieces.filter((p) => p.of === 'thing')
    if (!things.length) return null
    const unsure = things.filter((p) => p.read && (!p.read.good || p.read.good.price === undefined)).length
    return { total: things.length, unsure }
  }, [box, hasOrders, thread, turns, orders, goods])

  const route = useMemo(() => reply?.route ?? (turns.some((one) => one.way === 'in' && one.words.trim()) ? routeThread(turns) : null), [reply, turns])
  const lang = house.lang === 'vi' ? 'vi' : 'en'

  const makeDraft = async () => {
    setBusy(true)
    setError(false)
    try {
      // Only ask the server when the owner enabled outside AI rewriting; otherwise stay 100% local and instant.
      const useServer = house.inboxAi?.outsideAi === true && !!box.source.draftReply
      const next = useServer
        ? await box.source.draftReply!(thread.id)
        : await prepareReplyDraft(box, thread, turns)
      setReply(next)
    } catch {
      try {
        setReply(await prepareReplyDraft(box, thread, turns))
      } catch {
        setError(true)
      }
    } finally {
      setBusy(false)
    }
  }

  const kindLabel = (kind: DraftReply['sources'][number]['kind']) =>
    kind === 'product' ? t.product : kind === 'help' ? t.help : t.doc

  return (
    <div className="ws-assist">
      {reply ? (
        <div className="ws-draft-card" role="region" aria-label={t.draft}>
          <header>
            <b><Sparkles aria-hidden="true" />{t.draft}</b>
            <button type="button" className="ws-draft-x" aria-label={t.close} onClick={() => setReply(null)}>
              <X aria-hidden="true" />
            </button>
          </header>
          <p className="ws-draft-text">{reply.text}</p>
          {reply.route.requiresHuman && reply.route.escalationReason ? (
            <small className="ws-draft-warn" data-escalate="">
              <ShieldAlert aria-hidden="true" />
              {ACTION_LABELS[reply.route.suggestedAction][lang]}: {ESCALATION_LABELS[reply.route.escalationReason][lang]}
            </small>
          ) : null}
          {reply.blocked ? (
            <small className="ws-draft-warn"><AlertTriangle aria-hidden="true" />{t.blocked}</small>
          ) : reply.unknown ? (
            <small className="ws-draft-warn"><AlertTriangle aria-hidden="true" />{t.unknown}</small>
          ) : null}
          {reply.sources.length ? (
            <ul className="ws-draft-sources" aria-label={t.sources}>
              {reply.sources.map((src) => (
                <li key={`${src.kind}-${src.id}`}>
                  {src.kind === 'product' ? <Package aria-hidden="true" /> : <FileText aria-hidden="true" />}
                  <span><b>{kindLabel(src.kind)}: {src.label}</b><small>{src.detail}</small></span>
                </li>
              ))}
            </ul>
          ) : null}
          <footer>
            <button
              type="button"
              className="ws-draft-use"
              onClick={() => {
                onUse(reply.text)
                setReply(null)
              }}
            >
              <Check aria-hidden="true" />{t.use}
            </button>
          </footer>
        </div>
      ) : null}
      {error ? <p className="ws-draft-warn" role="alert">{t.failed}</p> : null}
      <div className="ws-assist-bar">
        <button type="button" className="ws-assist-pill" disabled={busy} onClick={() => void makeDraft()}>
          <Sparkles aria-hidden="true" />
          <span>{busy ? t.busy : reply ? t.redraft : t.draft}</span>
        </button>
        {route ? (
          <span
            className="ws-route-badge"
            data-lane={route.lane}
            data-escalate={route.requiresHuman || undefined}
            aria-label={`${t.route}: ${LANE_LABELS[route.lane][lang]}${route.requiresHuman ? ` · ${ACTION_LABELS[route.suggestedAction][lang]}` : ''}`}
          >
            {route.requiresHuman ? <ShieldAlert aria-hidden="true" /> : <Tag aria-hidden="true" />}
            <span>{LANE_LABELS[route.lane][lang]}</span>
            {route.requiresHuman ? <small>{ACTION_LABELS[route.suggestedAction][lang]}</small> : null}
          </span>
        ) : null}
        {orderHint ? (
          <a className="ws-assist-pill" data-order="" href={to('orders', 'chat', thread.id)}>
            <ShoppingBag aria-hidden="true" />
            <span>{t.order} ({orderHint.total})</span>
            {orderHint.unsure ? <small>{t.doubt.replace('{n}', String(orderHint.unsure))}</small> : null}
          </a>
        ) : null}
      </div>
    </div>
  )
}
