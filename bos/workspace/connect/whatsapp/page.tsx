// origin: siso build. WhatsApp phone connection page: plain-language states, QR pairing behind a team-visibility warning, and closed server notes.
import { useState } from 'react'
import { AlertTriangle, ChevronRight, Inbox, QrCode, RefreshCw, Settings } from 'lucide-react'
import { useBox } from '../../src/base/box.ts'
import { Head } from '../../src/base/parts.tsx'
import { to, when, words } from '../../src/base/words.ts'
import { shown } from '../../src/base/phones.ts'
import { code, codePath } from '../../src/doors/qr.ts'
import { useAskOwn, useOwn } from '../../src/own/ask.ts'
import { isOwner } from '../../src/base/line.ts'
import { useHas } from '../../src/modules.tsx'
import { AgreedSection } from './agreed-view.tsx'
import { toneForPhase, whatsappPhase } from './view.ts'
import type { LinkStatusView } from './wire.ts'
import './page.css'

const useT = words(
  {
    title: 'WhatsApp',
    sub: 'Connect your own WhatsApp phone so messages arrive in the Inbox.',
    loading: 'Checking the phone connection…',
    sUnconfigured: 'Not set up yet',
    hUnconfigured: 'WhatsApp is not set up yet',
    pUnconfigured: 'Ask whoever looks after your server to add the WhatsApp connection, or enter its details in Outside services.',
    sScan: 'Ready to scan',
    hScan: 'Scan a code with your phone to connect WhatsApp',
    pScan: 'Once linked, messages sent to that phone arrive in the Inbox.',
    warnTitle: 'Everyone on the team will see every chat on this phone',
    warnBody: 'Before you show the code, make sure you are using the business’s own phone, or ask whoever looks after the server to limit which chats are shared first.',
    showCode: 'I understand, show the code',
    freshCode: 'Get a fresh code',
    ownerOnly: 'Ask an owner to link the phone.',
    stepsHead: 'Three steps on the business’s phone',
    step1: 'Open WhatsApp on the business’s phone.',
    step2: 'Tap Settings, then Linked devices, then Link a device.',
    step3: 'Point the camera at this code.',
    qrAlt: 'WhatsApp pairing code',
    sConnected: 'Connected',
    hConnectedPhone: 'Messages to {phone} arrive in the Inbox',
    hConnectedPlain: 'Messages to this business’s number arrive in the Inbox',
    pConnected: 'Replies you type in the Inbox go straight back out on WhatsApp.',
    sReadonly: 'Connected · reading only',
    hReadonlyPhone: 'Messages to {phone} arrive in the Inbox, reading only',
    hReadonlyPlain: 'Messages arrive in the Inbox, reading only',
    pReadonly: 'New messages show up in the Inbox, but replies cannot be sent out yet. Ask whoever looks after the server to turn sending on.',
    sUnreachable: 'Not answering',
    hUnreachableSince: 'WhatsApp has not answered since {when}',
    hUnreachablePlain: 'WhatsApp is not answering right now',
    pUnreachable: 'Messages stay on the phone until the connection comes back. Try again in a moment, or tell whoever looks after the server.',
    openInbox: 'Open Inbox',
    openServices: 'Open Outside services',
    inboxWays: 'See both WhatsApp ways in Inbox settings',
    checkNow: 'Check for new messages',
    tryAgain: 'Try again',
    since: 'Connected since',
    today: 'Messages today',
    lastOne: 'Last message',
    noneYet: 'None yet',
    synced: 'Checked: {n} new',
    checkFailed: 'Could not reach the phone connection just now.',
    techTitle: 'For whoever looks after the server',
    techAddress: 'Connection address',
    techState: 'Current state',
    techSend: 'Sending replies',
    techSendOn: 'On (WA_SEND=1)',
    techSendOff: 'Off. Start with WA_SEND=1 to send replies',
    techChats: 'Allowed chats',
    techChatsAll: 'All chats on the linked phone',
    techChatsSome: '{n} chat(s) listed',
    techSync: 'Last checked',
    techError: 'Last error',
    techNotSet: 'Not set',
    techEnv: 'Set WA_LINK_URL and WA_LINK_TOKEN (or WA_LINK_TOKEN_FILE) on the server, or paste them in Outside services. Use WA_LINK_CHATS to limit chats and WA_SEND=1 to allow replies.',
  },
  {
    title: 'WhatsApp',
    sub: 'Kết nối điện thoại WhatsApp của cửa hàng để tin nhắn vào Hộp thư.',
    loading: 'Đang kiểm tra kết nối điện thoại…',
    sUnconfigured: 'Chưa thiết lập',
    hUnconfigured: 'WhatsApp chưa được thiết lập',
    pUnconfigured: 'Nhờ người phụ trách máy chủ thêm kết nối WhatsApp, hoặc nhập thông tin trong Dịch vụ bên ngoài.',
    sScan: 'Sẵn sàng quét mã',
    hScan: 'Quét mã bằng điện thoại để kết nối WhatsApp',
    pScan: 'Sau khi liên kết, tin nhắn gửi tới điện thoại đó sẽ vào Hộp thư.',
    warnTitle: 'Cả nhóm sẽ thấy mọi cuộc trò chuyện trên điện thoại này',
    warnBody: 'Trước khi hiện mã, hãy chắc chắn bạn đang dùng điện thoại riêng của cửa hàng, hoặc nhờ người phụ trách máy chủ giới hạn các cuộc trò chuyện được chia sẻ trước.',
    showCode: 'Tôi hiểu, hiện mã quét',
    freshCode: 'Lấy mã mới',
    ownerOnly: 'Nhờ chủ cửa hàng liên kết điện thoại.',
    stepsHead: 'Ba bước trên điện thoại của cửa hàng',
    step1: 'Mở WhatsApp trên điện thoại của cửa hàng.',
    step2: 'Chọn Cài đặt, rồi Thiết bị đã liên kết, rồi Liên kết thiết bị.',
    step3: 'Đưa máy ảnh vào mã này.',
    qrAlt: 'Mã ghép nối WhatsApp',
    sConnected: 'Đã kết nối',
    hConnectedPhone: 'Tin nhắn gửi tới {phone} sẽ vào Hộp thư',
    hConnectedPlain: 'Tin nhắn gửi tới số của cửa hàng sẽ vào Hộp thư',
    pConnected: 'Câu trả lời bạn gõ trong Hộp thư sẽ được gửi thẳng lại qua WhatsApp.',
    sReadonly: 'Đã kết nối · chỉ đọc',
    hReadonlyPhone: 'Tin nhắn gửi tới {phone} vào Hộp thư, chỉ đọc',
    hReadonlyPlain: 'Tin nhắn vào Hộp thư, chỉ đọc',
    pReadonly: 'Tin nhắn mới vẫn hiện trong Hộp thư, nhưng chưa gửi trả lời ra ngoài được. Nhờ người phụ trách máy chủ bật chế độ gửi tin.',
    sUnreachable: 'Không phản hồi',
    hUnreachableSince: 'WhatsApp không phản hồi từ {when}',
    hUnreachablePlain: 'WhatsApp hiện không phản hồi',
    pUnreachable: 'Tin nhắn vẫn còn trên điện thoại cho đến khi kết nối trở lại. Hãy thử lại sau ít phút, hoặc báo người phụ trách máy chủ.',
    openInbox: 'Mở Hộp thư',
    openServices: 'Mở Dịch vụ bên ngoài',
    inboxWays: 'Xem cả hai cách dùng WhatsApp trong cài đặt Hộp thư',
    checkNow: 'Kiểm tra tin mới',
    tryAgain: 'Thử lại',
    since: 'Kết nối từ',
    today: 'Tin nhắn hôm nay',
    lastOne: 'Tin gần nhất',
    noneYet: 'Chưa có',
    synced: 'Đã kiểm tra: {n} tin mới',
    checkFailed: 'Hiện chưa kết nối được với điện thoại.',
    techTitle: 'Dành cho người phụ trách máy chủ',
    techAddress: 'Địa chỉ kết nối',
    techState: 'Trạng thái hiện tại',
    techSend: 'Gửi tin trả lời',
    techSendOn: 'Đang bật (WA_SEND=1)',
    techSendOff: 'Đang tắt. Khởi chạy với WA_SEND=1 để gửi trả lời',
    techChats: 'Cuộc trò chuyện cho phép',
    techChatsAll: 'Tất cả cuộc trò chuyện trên điện thoại đã liên kết',
    techChatsSome: '{n} cuộc trò chuyện được chỉ định',
    techSync: 'Kiểm tra lần cuối',
    techError: 'Lỗi gần nhất',
    techNotSet: 'Chưa đặt',
    techEnv: 'Đặt WA_LINK_URL và WA_LINK_TOKEN (hoặc WA_LINK_TOKEN_FILE) trên máy chủ, hoặc dán trong Dịch vụ bên ngoài. Dùng WA_LINK_CHATS để giới hạn cuộc trò chuyện và WA_SEND=1 để bật gửi trả lời.',
  },
)

interface QrResult {
  ok: boolean
  state: string
  active: boolean
  png?: string
  text?: string
  error?: string
}

function QrSvg({ text, label }: { text: string; label: string }) {
  const grid = code(text)
  const size = grid.length + 8
  return (
    <svg className="ws-cwa-qr-svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={codePath(grid)} fill="black" />
    </svg>
  )
}

export default function WhatsappConnectPage() {
  const box = useBox()
  const t = useT()
  const has = useHas()
  const owner = isOwner(box.one('person', box.me))
  const { said, wrong, again } = useOwn<LinkStatusView>('whatsapp', '/status')
  const ask = useAskOwn('whatsapp')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState<QrResult | null>(null)
  const [note, setNote] = useState<{ text: string; crit?: boolean } | null>(null)

  const phase = whatsappPhase(said, !!wrong)
  const tone = toneForPhase(phase)
  const formattedPhone = said?.phone ? shown(said.phone) : ''

  const sync = async () => {
    setBusy(true)
    setNote(null)
    try {
      const res = await ask<{ synced: number }>('/sync', {})
      setNote({ text: t.synced.replace('{n}', String(res.synced)) })
      again()
    } catch {
      setNote({ text: t.checkFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const pair = async () => {
    setBusy(true)
    setNote(null)
    try {
      await ask('/pair', {})
      const got = await ask<QrResult>('/qr')
      setQr(got)
      if (!got.ok && got.error) setNote({ text: t.checkFailed, crit: true })
      again()
    } catch {
      setNote({ text: t.checkFailed, crit: true })
    } finally {
      setBusy(false)
    }
  }

  const stateName =
    phase === 'loading' ? t.loading
      : phase === 'unconfigured' ? t.sUnconfigured
        : phase === 'scan' ? t.sScan
          : phase === 'connected' ? t.sConnected
            : phase === 'readonly' ? t.sReadonly
              : t.sUnreachable

  const headline =
    phase === 'loading' ? t.loading
      : phase === 'unconfigured' ? t.hUnconfigured
        : phase === 'scan' ? t.hScan
          : phase === 'connected' ? (formattedPhone ? t.hConnectedPhone.replace('{phone}', formattedPhone) : t.hConnectedPlain)
            : phase === 'readonly' ? (formattedPhone ? t.hReadonlyPhone.replace('{phone}', formattedPhone) : t.hReadonlyPlain)
              : said?.unreachableSince ? t.hUnreachableSince.replace('{when}', when(said.unreachableSince)) : t.hUnreachablePlain

  const lead =
    phase === 'unconfigured' ? t.pUnconfigured
      : phase === 'scan' ? t.pScan
        : phase === 'connected' ? t.pConnected
          : phase === 'readonly' ? t.pReadonly
            : phase === 'unreachable' ? t.pUnreachable
              : ''

  const hasCode = phase === 'scan' && !!(qr?.png || qr?.text)

  return (
    <div className="ws-sheet ws-cwa">
      <Head title={t.title} line={t.sub} />
      <div className="ws-cwa-wrap">
        <section className="ws-cwa-hero">
          <span className="ws-cwa-state">
            <i className="ws-cwa-dot" data-tone={tone} aria-hidden="true" />
            {stateName}
          </span>
          <h2 className="ws-cwa-headline">{headline}</h2>
          {lead ? <p className="ws-cwa-lead">{lead}</p> : null}

          {phase === 'connected' || phase === 'readonly' ? (
            <div className="ws-cwa-acts">
              {has('inbox') ? (
                <a className="ws-do" href={to('inbox')}>
                  <Inbox size={16} aria-hidden="true" />
                  <span>{t.openInbox}</span>
                </a>
              ) : null}
              <button type="button" className="ws-do" data-quiet="" disabled={busy} onClick={() => void sync()}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>{t.checkNow}</span>
              </button>
            </div>
          ) : null}

          {phase === 'unconfigured' ? (
            <div className="ws-cwa-acts">
              {owner ? (
                <a className="ws-do" href={to('settings', 'services')}>
                  <Settings size={16} aria-hidden="true" />
                  <span>{t.openServices}</span>
                </a>
              ) : (
                <span className="ws-cwa-note">{t.ownerOnly}</span>
              )}
              {has('inbox') ? (
                <a className="ws-quiet" href={to('inbox', 'settings')}>
                  {t.inboxWays}
                </a>
              ) : null}
            </div>
          ) : null}

          {phase === 'unreachable' ? (
            <div className="ws-cwa-acts">
              <button type="button" className="ws-do" disabled={busy} onClick={again}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>{t.tryAgain}</span>
              </button>
              {has('inbox') ? (
                <a className="ws-quiet" href={to('inbox')}>
                  <Inbox size={16} aria-hidden="true" />
                  {t.openInbox}
                </a>
              ) : null}
            </div>
          ) : null}

          {note ? (
            <p className="ws-cwa-note" role={note.crit ? 'alert' : 'status'} data-crit={note.crit || undefined}>
              {note.text}
            </p>
          ) : null}
        </section>

        {phase === 'connected' || phase === 'readonly' ? (
          <dl className="ws-cwa-facts">
            <div className="ws-cwa-fact">
              <dt className="ws-cwa-fact-label">{t.since}</dt>
              <dd className="ws-cwa-fact-value">{said?.since ? when(said.since) : t.noneYet}</dd>
            </div>
            <div className="ws-cwa-fact">
              <dt className="ws-cwa-fact-label">{t.today}</dt>
              <dd className="ws-cwa-fact-value">{said?.todayCount ?? said?.syncedCount ?? 0}</dd>
            </div>
            <div className="ws-cwa-fact">
              <dt className="ws-cwa-fact-label">{t.lastOne}</dt>
              <dd className="ws-cwa-fact-value">{said?.lastMessageAt ? when(said.lastMessageAt) : t.noneYet}</dd>
            </div>
          </dl>
        ) : null}

        {phase === 'scan' && !hasCode ? (
          <section className="ws-cwa-warn" aria-live="polite">
            <AlertTriangle className="ws-cwa-warn-icon" size={20} aria-hidden="true" />
            <div className="ws-cwa-warn-body">
              <p className="ws-cwa-warn-title">{t.warnTitle}</p>
              <p className="ws-cwa-warn-text">{t.warnBody}</p>
              <div className="ws-cwa-acts">
                {owner ? (
                  <button type="button" className="ws-do" disabled={busy} onClick={() => void pair()}>
                    <QrCode size={16} aria-hidden="true" />
                    <span>{t.showCode}</span>
                  </button>
                ) : (
                  <span className="ws-cwa-note">{t.ownerOnly}</span>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {hasCode ? (
          <section className="ws-cwa-scan">
            <div className="ws-cwa-qr-box">
              {qr?.png ? (
                <img className="ws-cwa-qr-img" src={qr.png} alt={t.qrAlt} width={224} height={224} />
              ) : qr?.text ? (
                <QrSvg text={qr.text} label={t.qrAlt} />
              ) : null}
            </div>
            <div className="ws-cwa-steps-wrap">
              <h3 className="ws-cwa-steps-head">{t.stepsHead}</h3>
              <ol className="ws-cwa-steps">
                <li className="ws-cwa-step"><span className="ws-cwa-step-num" aria-hidden="true">1</span><span>{t.step1}</span></li>
                <li className="ws-cwa-step"><span className="ws-cwa-step-num" aria-hidden="true">2</span><span>{t.step2}</span></li>
                <li className="ws-cwa-step"><span className="ws-cwa-step-num" aria-hidden="true">3</span><span>{t.step3}</span></li>
              </ol>
              <p className="ws-cwa-note">{t.warnTitle}</p>
              <div className="ws-cwa-acts">
                <button type="button" className="ws-do" data-quiet="" disabled={busy} onClick={() => void pair()}>
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>{t.freshCode}</span>
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {owner && phase !== 'unconfigured' ? (
          <AgreedSection ready={phase === 'connected' || phase === 'readonly'} />
        ) : null}

        <details className="ws-cwa-tech">
          <summary className="ws-cwa-tech-sum">
            <ChevronRight className="ws-cwa-tech-chev" size={16} aria-hidden="true" />
            <span>{t.techTitle}</span>
          </summary>
          <div className="ws-cwa-tech-body">
            <dl className="ws-cwa-tech-list">
              <div className="ws-cwa-tech-row">
                <dt className="ws-cwa-tech-key">{t.techAddress}</dt>
                <dd className="ws-cwa-tech-val"><code className="ws-cwa-tech-code">{said?.address ?? t.techNotSet}</code></dd>
              </div>
              <div className="ws-cwa-tech-row">
                <dt className="ws-cwa-tech-key">{t.techState}</dt>
                <dd className="ws-cwa-tech-val"><code className="ws-cwa-tech-code">{said?.state ?? 'unknown'}</code></dd>
              </div>
              <div className="ws-cwa-tech-row">
                <dt className="ws-cwa-tech-key">{t.techSend}</dt>
                <dd className="ws-cwa-tech-val">{said?.sendEnabled ? t.techSendOn : t.techSendOff}</dd>
              </div>
              <div className="ws-cwa-tech-row">
                <dt className="ws-cwa-tech-key">{t.techChats}</dt>
                <dd className="ws-cwa-tech-val">{said?.chatLimit ? t.techChatsSome.replace('{n}', String(said.chatLimit)) : t.techChatsAll}</dd>
              </div>
              {said?.lastSyncAt ? (
                <div className="ws-cwa-tech-row">
                  <dt className="ws-cwa-tech-key">{t.techSync}</dt>
                  <dd className="ws-cwa-tech-val">{when(said.lastSyncAt)}</dd>
                </div>
              ) : null}
              {wrong?.message || said?.lastError ? (
                <div className="ws-cwa-tech-row">
                  <dt className="ws-cwa-tech-key">{t.techError}</dt>
                  <dd className="ws-cwa-tech-val"><code className="ws-cwa-tech-code">{wrong?.message || said?.lastError}</code></dd>
                </div>
              ) : null}
            </dl>
            <p className="ws-cwa-tech-hint">{t.techEnv}</p>
            <a className="ws-cwa-link" href={to('settings', 'services')}>
              <Settings className="ws-cwa-link-icon" size={16} aria-hidden="true" />
              <span>{t.openServices}</span>
            </a>
          </div>
        </details>
      </div>
    </div>
  )
}
