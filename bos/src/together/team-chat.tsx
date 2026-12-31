// uihub: siso:bos-team-chat
// Rooms and people on the left, live conversation on the right. Supports replies, drawn-icon reactions (no emoji fonts),
// live business record cards, unread divider, per-room drafts, seen-by faces, and jump-to-newest. An agent colleague
// sits in the room with its own mark: shows step-by-step work, asks before acting with Approve and Change, and offers
// undo after acting.
import { useCallback, useMemo, useRef, useState } from 'react'
import { useSized } from '../hooks/page.ts'
import {
  ArrowDown,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  CornerUpLeft,
  Flame,
  Hash,
  Heart,
  LoaderCircle,
  Package,
  Pencil,
  SmilePlus,
  Star,
  ThumbsUp,
  Undo2,
  X,
} from 'lucide-react'
import { Button, StatusBadge, formatMoney, type Tone } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Composer, type ComposerCommand, type ComposerMention } from './composer.tsx'
import { classifyChatMessage } from './safety-rules.ts'
import { ActorMark, formatClock, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export type ReactionKey = 'like' | 'love' | 'fire' | 'check' | 'star'

export interface ChatReaction {
  key: ReactionKey
  count: number
  mine?: boolean
}

export interface ChatRecordCard {
  code: string
  title: string
  kind: string
  status?: string
  tone?: Tone
  amount?: number
  onOpen?: () => void
}

export interface ChatAgentStep {
  id: string
  label: string
  state: 'done' | 'running' | 'waiting' | 'failed'
}

export interface ChatAgentAction {
  id: string
  prompt: string
  detail?: string
  state: 'pending' | 'approved' | 'done' | 'undone'
  summary?: string
  onApprove?: () => void
  onChange?: () => void
  onUndo?: () => void
}

export interface TeamMessage {
  id: string
  roomId: string
  author: TogetherActor
  at: string
  text: string
  replyTo?: { author: string; excerpt: string }
  reactions?: ChatReaction[]
  recordCard?: ChatRecordCard
  agentSteps?: ChatAgentStep[]
  agentAction?: ChatAgentAction
  unread?: boolean
  /** Optional local voice-note transcript; hidden automatically when workspace is privacy-fenced. (#483) */
  voiceTranscript?: string
}

export interface ChatRoom {
  id: string
  name: string
  kind: 'channel' | 'dm' | 'agent'
  unread?: number
  preview?: string
  lastAt?: string
  actor?: TogetherActor
}

export interface TeamChatProps extends BosCommon {
  rooms: ChatRoom[]
  messages: TeamMessage[]
  activeRoomId?: string
  onRoomChange?: (roomId: string) => void
  onSend?: (roomId: string, text: string, replyToId?: string) => void
  onReact?: (messageId: string, reaction: ReactionKey) => void
  mentions?: ComposerMention[]
  commands?: ComposerCommand[]
  onVoiceNote?: () => void
  /** Hide voice-note transcripts automatically for privacy-fenced workspaces. (#483) */
  privacyFenced?: boolean
  title?: string
}

const REACTION_ICONS: Record<ReactionKey, typeof ThumbsUp> = {
  like: ThumbsUp,
  love: Heart,
  fire: Flame,
  check: Check,
  star: Star,
}
const REACTION_ORDER: ReactionKey[] = ['like', 'love', 'fire', 'check', 'star']

export function TeamChat({
  rooms,
  messages,
  activeRoomId,
  onRoomChange,
  onSend,
  onReact,
  mentions = [],
  commands = [],
  onVoiceNote,
  privacyFenced,
  title,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TeamChatProps) {
  const t = useBosT()
  const [localRoom, setLocalRoom] = useState(rooms[0]?.id ?? '')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [replyingTo, setReplyingTo] = useState<TeamMessage | null>(null)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [expandedSteps, setExpandedSteps] = useState<ReadonlySet<string>>(() => new Set())
  const [localReactions, setLocalReactions] = useState<Record<string, ChatReaction[]>>({})
  const [agentOverrides, setAgentOverrides] = useState<Record<string, ChatAgentAction['state']>>({})
  const [questionsOnly, setQuestionsOnly] = useState(false)
  const [showJump, setShowJump] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)

  const roomId = activeRoomId ?? localRoom
  const activeRoom = useMemo(() => rooms.find((r) => r.id === roomId) ?? rooms[0] ?? null, [rooms, roomId])
  const roomMessages = useMemo(() => {
    const raw = messages.filter((m) => m.roomId === activeRoom?.id)
    if (!questionsOnly) return raw
    return raw.filter((m) => classifyChatMessage(m.text).isQuestion)
  }, [messages, activeRoom?.id, questionsOnly])
  const win = useWindow(roomMessages, 50)
  const firstUnreadIdx = useMemo(() => win.shown.findIndex((m) => m.unread), [win.shown])

  const selectRoom = useCallback((id: string) => {
    if (activeRoomId === undefined) setLocalRoom(id)
    onRoomChange?.(id)
    setMobileOpen(true)
    setReplyingTo(null)
    setPickerFor(null)
  }, [activeRoomId, onRoomChange])

  useSized(scrollerRef, (el) => setShowJump(el.scrollHeight - el.scrollTop - el.clientHeight > 80), `${activeRoom?.id} ${win.shown.length}`)

  const onScroll = () => {
    const el = scrollerRef.current
    if (!el) return
    setShowJump(el.scrollHeight - el.scrollTop - el.clientHeight > 80)
  }

  const jumpToNewest = () => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    setShowJump(false)
  }

  const toggleReaction = (msg: TeamMessage, key: ReactionKey) => {
    const base = localReactions[msg.id] ?? msg.reactions ?? []
    const existing = base.find((r) => r.key === key)
    let next: ChatReaction[]
    if (existing) {
      next = existing.mine
        ? base.map((r) => (r.key === key ? { ...r, mine: false, count: Math.max(0, r.count - 1) } : r)).filter((r) => r.count > 0)
        : base.map((r) => (r.key === key ? { ...r, mine: true, count: r.count + 1 } : r))
    } else {
      next = [...base, { key, count: 1, mine: true }]
    }
    setLocalReactions((prev) => ({ ...prev, [msg.id]: next }))
    setPickerFor(null)
    onReact?.(msg.id, key)
  }

  const toggleSteps = (msgId: string) => {
    setExpandedSteps((prev) => {
      const next = new Set(prev)
      if (next.has(msgId)) next.delete(msgId)
      else next.add(msgId)
      return next
    })
  }

  const channels = rooms.filter((r) => r.kind === 'channel')
  const peopleRooms = rooms.filter((r) => r.kind !== 'channel')

  const renderRoomItem = (room: ChatRoom) => {
    const selected = activeRoom?.id === room.id
    return (
      <li key={room.id}>
        <button
          type="button"
          className="bos-chat-room"
          data-selected={selected || undefined}
          onClick={() => selectRoom(room.id)}
        >
          {room.kind === 'channel' ? (
            <span className="bos-chat-hash" aria-hidden="true"><Hash size={15} /></span>
          ) : (
            <ActorMark actor={room.actor ?? { id: room.id, name: room.name, kind: room.kind === 'agent' ? 'agent' : 'person' }} size={30} />
          )}
          <span className="bos-chat-room-copy">
            <span className="bos-chat-room-top">
              <b className="bos-trunc">{room.name}</b>
              {room.lastAt ? <time className="bos-num">{formatClock(room.lastAt)}</time> : null}
            </span>
            {room.preview ? <small className="bos-trunc bos-muted">{room.preview}</small> : null}
          </span>
          {room.unread ? <span className="bos-chat-badge bos-num">{room.unread > 99 ? '99+' : room.unread}</span> : null}
        </button>
      </li>
    )
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('chat.label')} height={580}>
      {() => (
        <div
          className={joinCls('bos bos-chat', className)}
          data-mobile-open={mobileOpen || undefined}
          aria-label={title ?? t('chat.label')}
        >
          <aside className="bos-chat-rail" aria-label={t('chat.rooms')}>
            <header className="bos-chat-rail-head">
              <h1>{title ?? t('chat.label')}</h1>
            </header>
            <div className="bos-chat-rail-scroll">
              {channels.length > 0 ? (
                <section className="bos-chat-section">
                  <h2>{t('chat.channels')}</h2>
                  <ul>{channels.map(renderRoomItem)}</ul>
                </section>
              ) : null}
              {peopleRooms.length > 0 ? (
                <section className="bos-chat-section">
                  <h2>{t('chat.people')}</h2>
                  <ul>{peopleRooms.map(renderRoomItem)}</ul>
                </section>
              ) : null}
            </div>
          </aside>

          <section className="bos-chat-main" aria-label={activeRoom?.name ?? t('chat.label')}>
            <header className="bos-chat-head">
              <button type="button" className="bos-chat-back" onClick={() => setMobileOpen(false)}>
                <ArrowLeft size={16} aria-hidden="true" />
                {t('chat.back')}
              </button>
              {activeRoom ? (
                <>
                  {activeRoom.kind === 'channel' ? (
                    <span className="bos-chat-hash" aria-hidden="true"><Hash size={16} /></span>
                  ) : (
                    <ActorMark actor={activeRoom.actor ?? { id: activeRoom.id, name: activeRoom.name, kind: activeRoom.kind === 'agent' ? 'agent' : 'person' }} size={28} />
                  )}
                  <div className="bos-chat-head-copy">
                    <b className="bos-trunc">{activeRoom.name}</b>
                    {drafts[activeRoom.id]?.trim() ? <small className="bos-muted">{t('chat.draftKept')}</small> : null}
                  </div>
                </>
              ) : null}
              <button
                type="button"
                className="bos-chat-filter-btn"
                aria-pressed={questionsOnly}
                onClick={() => setQuestionsOnly((v) => !v)}
              >
                {t('chat.questionsOnly')}
              </button>
            </header>

            <div className="bos-chat-scroll-wrap">
              <div ref={scrollerRef} className="bos-chat-scroll" onScroll={onScroll} role="log" aria-live="polite">
                {win.hasMore ? (
                  <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} />
                ) : null}

                {!win.shown.length ? (
                  <p className="bos-chat-empty bos-muted">{t('chat.empty')}</p>
                ) : (
                  win.shown.map((msg, idx) => {
                    const reactions = localReactions[msg.id] ?? msg.reactions ?? []
                    const isAgent = msg.author.kind === 'agent'
                    const stepsOpen = expandedSteps.has(msg.id)
                    const actionState = msg.agentAction ? (agentOverrides[msg.agentAction.id] ?? msg.agentAction.state) : undefined
                    return (
                      <div key={msg.id}>
                        {idx === firstUnreadIdx ? (
                          <div className="bos-chat-unread-line" role="separator">
                            <span>{t('chat.unreadLine')}</span>
                          </div>
                        ) : null}
                        <article className="bos-chat-msg" data-agent={isAgent || undefined}>
                          <ActorMark actor={msg.author} size={34} />
                          <div className="bos-chat-msg-body">
                            <div className="bos-chat-msg-head">
                              <b>{msg.author.name}</b>
                              {isAgent ? <StatusBadge tone="info">{t('chat.agentMark')}</StatusBadge> : null}
                              <time className="bos-num bos-muted">{formatClock(msg.at)}</time>
                              {!readOnly ? (
                                <span className="bos-chat-msg-tools">
                                  <button type="button" aria-label={t('chat.reply')} onClick={() => setReplyingTo(msg)}>
                                    <CornerUpLeft size={13} aria-hidden="true" />
                                  </button>
                                  <button type="button" aria-label={t('chat.react')} onClick={() => setPickerFor((cur) => (cur === msg.id ? null : msg.id))}>
                                    <SmilePlus size={13} aria-hidden="true" />
                                  </button>
                                </span>
                              ) : null}
                            </div>

                            {msg.replyTo ? (
                              <div className="bos-chat-quote">
                                <CornerUpLeft size={12} aria-hidden="true" />
                                <b>{msg.replyTo.author}</b>
                                <span className="bos-trunc">{msg.replyTo.excerpt}</span>
                              </div>
                            ) : null}

                            <p className="bos-chat-text" dir="auto">{msg.text}</p>

                            {msg.voiceTranscript && !privacyFenced ? (
                              <details className="bos-chat-transcript">
                                <summary>{t('chat.transcript')}</summary>
                                <p dir="auto">{msg.voiceTranscript}</p>
                              </details>
                            ) : null}

                            {msg.recordCard ? (
                              <div className="bos-chat-record">
                                <span className="bos-chat-record-icon" aria-hidden="true"><Package size={16} /></span>
                                <div className="bos-chat-record-copy">
                                  <div className="bos-chat-record-top">
                                    <span className="bos-inbox-ref bos-num">{msg.recordCard.code}</span>
                                    {msg.recordCard.status ? (
                                      <StatusBadge tone={msg.recordCard.tone ?? 'info'}>{msg.recordCard.status}</StatusBadge>
                                    ) : null}
                                  </div>
                                  <b className="bos-trunc" dir="auto">{msg.recordCard.title}</b>
                                  <small className="bos-muted">{msg.recordCard.kind}</small>
                                </div>
                                {msg.recordCard.amount != null ? (
                                  <strong className="bos-num">{formatMoney(msg.recordCard.amount)}</strong>
                                ) : null}
                              </div>
                            ) : null}

                            {msg.agentSteps?.length ? (
                              <div className="bos-chat-steps">
                                <button type="button" className="bos-chat-steps-toggle" aria-expanded={stepsOpen} onClick={() => toggleSteps(msg.id)}>
                                  {stepsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                  <span>{t('chat.steps', { count: msg.agentSteps.length })}</span>
                                </button>
                                {stepsOpen ? (
                                  <ol>
                                    {msg.agentSteps.map((step) => (
                                      <li key={step.id} data-state={step.state}>
                                        {step.state === 'done' ? <Check size={12} /> : step.state === 'running' ? <LoaderCircle size={12} className="bos-chat-spin" /> : <span className="bos-chat-step-dot" />}
                                        <span>{step.label}</span>
                                      </li>
                                    ))}
                                  </ol>
                                ) : null}
                              </div>
                            ) : null}

                            {msg.agentAction ? (
                              <div className="bos-chat-agent-action" data-state={actionState}>
                                <div className="bos-chat-agent-copy">
                                  <b>{msg.agentAction.prompt}</b>
                                  {msg.agentAction.detail ? <small className="bos-muted">{msg.agentAction.detail}</small> : null}
                                  {actionState === 'approved' ? <small className="bos-chat-agent-done">{t('chat.actionApproved')}</small> : null}
                                  {actionState === 'undone' ? <small className="bos-muted">{t('chat.actionUndone')}</small> : null}
                                </div>
                                {!readOnly ? (
                                  <div className="bos-chat-agent-btns">
                                    {actionState === 'pending' ? (
                                      <>
                                        <Button size="sm" onClick={() => { setAgentOverrides((p) => ({ ...p, [msg.agentAction!.id]: 'approved' })); msg.agentAction!.onApprove?.() }}>
                                          <Check size={13} aria-hidden="true" />{t('chat.approve')}
                                        </Button>
                                        <Button size="sm" variant="outline" onClick={() => msg.agentAction!.onChange?.()}>
                                          <Pencil size={13} aria-hidden="true" />{t('chat.change')}
                                        </Button>
                                      </>
                                    ) : null}
                                    {(actionState === 'done' || actionState === 'approved') ? (
                                      <Button size="sm" variant="outline" onClick={() => { setAgentOverrides((p) => ({ ...p, [msg.agentAction!.id]: 'undone' })); msg.agentAction!.onUndo?.() }}>
                                        <Undo2 size={13} aria-hidden="true" />{t('chat.undo')}
                                      </Button>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            ) : null}

                            {pickerFor === msg.id && !readOnly ? (
                              <div className="bos-chat-react-picker" role="group" aria-label={t('chat.react')}>
                                {REACTION_ORDER.map((rk) => {
                                  const Icon = REACTION_ICONS[rk]
                                  return (
                                    <button key={rk} type="button" aria-label={t(`chat.reaction.${rk}`)} onClick={() => toggleReaction(msg, rk)}>
                                      <Icon size={14} aria-hidden="true" />
                                    </button>
                                  )
                                })}
                                <button type="button" aria-label={t('chat.close')} onClick={() => setPickerFor(null)}>
                                  <X size={13} aria-hidden="true" />
                                </button>
                              </div>
                            ) : null}

                            {reactions.length > 0 ? (
                              <div className="bos-chat-msg-foot">
                                {reactions.length > 0 ? (
                                  <div className="bos-chat-reactions">
                                    {reactions.map((r) => {
                                      const Icon = REACTION_ICONS[r.key]
                                      return (
                                        <button
                                          key={r.key}
                                          type="button"
                                          data-mine={r.mine || undefined}
                                          onClick={() => !readOnly && toggleReaction(msg, r.key)}
                                          aria-pressed={Boolean(r.mine)}
                                          aria-label={`${t(`chat.reaction.${r.key}`)} ${r.count}`}
                                        >
                                          <Icon size={12} aria-hidden="true" />
                                          <span className="bos-num">{r.count}</span>
                                        </button>
                                      )
                                    })}
                                  </div>
                                ) : <span />}
                              </div>
                            ) : null}
                          </div>
                        </article>
                      </div>
                    )
                  })
                )}
              </div>

              {showJump ? (
                <button type="button" className="bos-chat-jump" onClick={jumpToNewest}>
                  <ArrowDown size={13} aria-hidden="true" />
                  {t('chat.jumpNewest')}
                </button>
              ) : null}
            </div>

            {activeRoom && !readOnly ? (
              <div className="bos-chat-compose-wrap">
                <Composer
                  value={drafts[activeRoom.id] ?? ''}
                  onChange={(v) => setDrafts((prev) => ({ ...prev, [activeRoom.id]: v }))}
                  mentions={mentions}
                  commands={commands}
                  onVoiceNote={onVoiceNote}
                  replyLabel={replyingTo ? t('chat.replyingTo', { name: replyingTo.author.name }) : undefined}
                  onCancelReply={() => setReplyingTo(null)}
                  onSubmit={({ text }) => {
                    onSend?.(activeRoom.id, text, replyingTo?.id)
                    setDrafts((prev) => ({ ...prev, [activeRoom.id]: '' }))
                    setReplyingTo(null)
                  }}
                />
              </div>
            ) : null}
          </section>
        </div>
      )}
    </BosFrame>
  )
}
