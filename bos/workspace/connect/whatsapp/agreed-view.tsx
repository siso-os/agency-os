// origin: siso build. Calm owner-only section for choosing which WhatsApp chats may be read for agreed items.
import { useState } from 'react'
import { CheckCircle2, FileText, ListTodo, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react'
import { to, words } from '../../src/base/words.ts'
import { useAskOwn, useOwn } from '../../src/own/ask.ts'
import type { AgreedItem, AgreedSummaryView } from './agreed.ts'
import type { AgreedChatOption } from './agreed-store.ts'

const useT = words(
  {
    title: 'Agreed in WhatsApp',
    sub: 'Pick the exact chats allowed to be read. Nothing else is opened or stored.',
    aiLabel: 'Allow outside AI for picked chats',
    aiOff: 'Off — checked locally on this server only.',
    aiOn: 'On — names, phone numbers, addresses and bank numbers are masked before leaving this server.',
    pickChats: 'Choose chats',
    hideChats: 'Hide list',
    scan: 'Check agreed items',
    emptyPicked: 'No chats picked yet — nothing has been read.',
    readCount: '{n} read',
    unpick: 'Remove',
    unpicked: 'Removed and deleted everything read from this chat.',
    pickFailed: 'Could not update chats right now.',
    scanDone: 'Checked {s} chat(s), found {a} new item(s).',
    scanEmpty: 'Pick at least one chat first.',
    noChats: 'No chats found on the linked phone.',
    itemsTitle: 'Agreed items to confirm',
    noItems: 'No pending agreed items yet.',
    byWhen: 'By',
    saveNote: 'Save private note',
    saveTask: 'Make task',
    dismiss: 'Skip',
    savedNote: 'Saved as private note',
    openNote: 'Open note',
    savedTask: 'Added to tasks',
    group: 'Group',
  },
  {
    title: 'Thỏa thuận từ WhatsApp',
    sub: 'Chọn đúng cuộc trò chuyện được phép đọc. Các cuộc trò chuyện khác không bao giờ bị mở hoặc lưu.',
    aiLabel: 'Cho phép gửi tới AI bên ngoài',
    aiOff: 'Đang tắt — chỉ phân tích ngay trên máy chủ của bạn.',
    aiOn: 'Đang bật — tên, SĐT, địa chỉ và số TK được che trước khi rời máy chủ.',
    pickChats: 'Chọn cuộc trò chuyện',
    hideChats: 'Ẩn danh sách',
    scan: 'Đọc thỏa thuận',
    emptyPicked: 'Chưa chọn cuộc trò chuyện nào — chưa đọc bất kỳ tin nào.',
    readCount: '{n} tin đã đọc',
    unpick: 'Bỏ chọn',
    unpicked: 'Đã bỏ chọn và xoá toàn bộ tin đã đọc từ cuộc trò chuyện này.',
    pickFailed: 'Chưa cập nhật được danh sách lúc này.',
    scanDone: 'Đã đọc {s} cuộc trò chuyện, thêm {a} mục mới.',
    scanEmpty: 'Hãy chọn ít nhất một cuộc trò chuyện trước.',
    noChats: 'Chưa thấy cuộc trò chuyện nào trên điện thoại đã liên kết.',
    itemsTitle: 'Danh sách chờ xác nhận',
    noItems: 'Chưa có thỏa thuận nào chờ xác nhận.',
    byWhen: 'Hạn',
    saveNote: 'Lưu ghi chú riêng',
    saveTask: 'Tạo việc',
    dismiss: 'Bỏ qua',
    savedNote: 'Đã lưu ghi chú riêng',
    openNote: 'Mở ghi chú',
    savedTask: 'Đã tạo việc',
    group: 'Nhóm',
  },
)

export function AgreedSection({ ready }: { ready: boolean }) {
  const t = useT()
  const ask = useAskOwn('whatsapp')
  const { said: summary, again } = useOwn<AgreedSummaryView>('whatsapp', '/agreed')
  const [chats, setChats] = useState<AgreedChatOption[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ text: string; crit?: boolean } | null>(null)

  const picked = summary?.picked ?? []
  const pickedNames = summary?.pickedNames ?? {}
  const msgCounts = summary?.messageCountByChat ?? {}
  const outsideAi = summary?.outsideAi === true
  const items = summary?.items ?? []

  const toggleChatList = async () => {
    if (chats !== null) {
      setChats(null)
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      const res = await ask<{ ok: boolean; chats: AgreedChatOption[]; error?: string }>('/agreed/chats')
      if (!res.ok) setStatus({ text: res.error || t.pickFailed, crit: true })
      else setChats(res.chats)
    } catch {
      setStatus({ text: t.pickFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const setPicked = async (jid: string, next: boolean, name?: string) => {
    setBusy(true)
    setStatus(null)
    const prevChats = chats
    setChats((cur) => cur?.map((c) => (c.jid === jid ? { ...c, picked: next, messageCount: next ? c.messageCount : 0 } : c)) ?? null)
    try {
      const res = await ask<{ ok: boolean; state: AgreedSummaryView; error?: string }>('/agreed/pick', { jid, picked: next, name })
      if (!res.ok) {
        setChats(prevChats)
        setStatus({ text: res.error || t.pickFailed, crit: true })
        return
      }
      if (!next) setStatus({ text: t.unpicked })
      again()
    } catch {
      setChats(prevChats)
      setStatus({ text: t.pickFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const scan = async () => {
    if (!picked.length) {
      setStatus({ text: t.scanEmpty })
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      const res = await ask<{ ok: boolean; scanned: number; added: number; error?: string }>('/agreed/scan', {})
      if (!res.ok) setStatus({ text: res.error || t.pickFailed, crit: true })
      else setStatus({ text: t.scanDone.replace('{s}', String(res.scanned)).replace('{a}', String(res.added)) })
      again()
    } catch {
      setStatus({ text: t.pickFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const toggleAi = async (next: boolean) => {
    setBusy(true)
    setStatus(null)
    try {
      await ask('/agreed/ai', { outsideAi: next })
      again()
    } catch {
      setStatus({ text: t.pickFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (item: AgreedItem, as: 'note' | 'task' | 'dismiss') => {
    setBusy(true)
    setStatus(null)
    try {
      const res = await ask<{ ok: boolean; error?: string }>('/agreed/confirm', { id: item.id, as })
      if (!res.ok) setStatus({ text: res.error || t.pickFailed, crit: true })
      again()
    } catch {
      setStatus({ text: t.pickFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ws-cwa-agreed" aria-label={t.title}>
      <div className="ws-cwa-agreed-head">
        <h3 className="ws-cwa-steps-head">{t.title}</h3>
        <p className="ws-cwa-note">{t.sub}</p>
      </div>

      <label className="ws-cwa-ai-row">
        <input
          type="checkbox"
          checked={outsideAi}
          disabled={busy}
          onChange={(e) => void toggleAi(e.target.checked)}
        />
        <span className="ws-cwa-ai-copy">
          <strong><ShieldCheck size={14} aria-hidden="true" /> {t.aiLabel}</strong>
          <small>{outsideAi ? t.aiOn : t.aiOff}</small>
        </span>
      </label>

      {ready ? (
        <div className="ws-cwa-acts">
          <button type="button" className="ws-do" data-quiet="" disabled={busy} onClick={() => void toggleChatList()}>
            <span>{chats === null ? t.pickChats : t.hideChats}</span>
          </button>
          <button type="button" className="ws-do" disabled={busy || !picked.length} onClick={() => void scan()}>
            <RefreshCw size={16} aria-hidden="true" />
            <span>{t.scan}</span>
          </button>
        </div>
      ) : null}

      {chats !== null ? (
        <div className="ws-cwa-picker">
          {chats.length === 0 ? (
            <p className="ws-cwa-note">{t.noChats}</p>
          ) : (
            chats.map((c) => (
              <label key={c.jid} className="ws-cwa-chat-row">
                <input
                  type="checkbox"
                  checked={c.picked}
                  disabled={busy}
                  onChange={(e) => void setPicked(c.jid, e.target.checked, c.name || c.jid)}
                />
                <span className="ws-cwa-chat-name">
                  {c.name || c.jid}
                  {c.isGroup ? <em className="ws-cwa-tag">{t.group}</em> : null}
                </span>
              </label>
            ))
          )}
        </div>
      ) : null}

      {picked.length === 0 ? (
        <p className="ws-cwa-note">{t.emptyPicked}</p>
      ) : (
        <ul className="ws-cwa-picked">
          {picked.map((jid) => (
            <li key={jid} className="ws-cwa-picked-row">
              <span className="ws-cwa-chat-name">
                {pickedNames[jid] || jid}
                <small className="ws-cwa-count">{t.readCount.replace('{n}', String(msgCounts[jid] ?? 0))}</small>
              </span>
              <button
                type="button"
                className="ws-quiet ws-cwa-unpick"
                disabled={busy}
                onClick={() => void setPicked(jid, false)}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>{t.unpick}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {status ? (
        <p className="ws-cwa-note" role={status.crit ? 'alert' : 'status'} data-crit={status.crit || undefined}>
          {status.text}
        </p>
      ) : null}

      <div className="ws-cwa-items">
        <h4 className="ws-cwa-items-head">{t.itemsTitle}</h4>
        {items.length === 0 ? (
          <p className="ws-cwa-note">{t.noItems}</p>
        ) : (
          <ul className="ws-cwa-item-list">
            {items.map((item) => (
              <li key={item.id} className="ws-cwa-item" data-state={item.state}>
                <div className="ws-cwa-item-meta">
                  <strong>{item.who}</strong>
                  <span>{item.chatName}</span>
                  {item.byWhen ? <span className="ws-cwa-due">{t.byWhen}: {item.byWhen}</span> : null}
                </div>
                <p className="ws-cwa-item-what">{item.what}</p>
                {item.state === 'pending' ? (
                  <div className="ws-cwa-item-acts">
                    <button type="button" className="ws-do" disabled={busy} onClick={() => void confirm(item, 'note')}>
                      <FileText size={14} aria-hidden="true" />
                      <span>{t.saveNote}</span>
                    </button>
                    <button type="button" className="ws-do" data-quiet="" disabled={busy} onClick={() => void confirm(item, 'task')}>
                      <ListTodo size={14} aria-hidden="true" />
                      <span>{t.saveTask}</span>
                    </button>
                    <button type="button" className="ws-quiet" disabled={busy} onClick={() => void confirm(item, 'dismiss')} aria-label={t.dismiss}>
                      <X size={14} aria-hidden="true" />
                      <span>{t.dismiss}</span>
                    </button>
                  </div>
                ) : item.state === 'saved_note' ? (
                  <div className="ws-cwa-item-done">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{t.savedNote}</span>
                    {item.docId ? <a className="ws-cwa-link" href={to('docs', item.docId)}>{t.openNote}</a> : null}
                  </div>
                ) : (
                  <div className="ws-cwa-item-done">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{t.savedTask}</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
