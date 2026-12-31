// origin: siso build. Stand-in answers for the four connect blocks (WhatsApp, Client page, Task board, Haravan) when looking around without a server.
// Uses only the sample businesses' own names, RFC-safe fictional numbers (+1-555-01xx), and RFC 2606 .example addresses.
import type { Box } from '../src/base/box.ts'
import type { Source } from '../src/base/model.ts'
import { dayKey } from '../src/fields/values.ts'
import type { ClientDeskStatus } from './client-desk/client.ts'
import type { HaravanStatus } from './haravan/page.tsx'
import type { TaskOsStatus } from './task-os/client.ts'
import type { LinkStatusView } from './whatsapp/wire.ts'

const MINUTE = 60_000
const HOUR = 3_600_000
const DAY = 86_400_000

/** Read an optional preview state from either `?state=` or `#/<page>?state=` so the camera can show every state cleanly. */
function wantedState(): string {
  if (typeof location === 'undefined') return ''
  const hashQuery = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?') + 1) : ''
  const fromHash = new URLSearchParams(hashQuery).get('state')
  if (fromHash) return fromHash.trim().toLowerCase()
  return (new URLSearchParams(location.search).get('state') ?? '').trim().toLowerCase()
}

export function pretendConnect(box: Box): Required<Pick<Source, 'own'>> {
  let extraSynced = 0

  return {
    async own(id, path) {
      const house = box.one('house', 'house')
      const me = box.one('person', box.me)
      const lang = house?.lang === 'vi' ? 'vi' : 'en'
      const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
      const name = house?.name || 'Sample House'
      const isAgency = /paper moon/i.test(name)
      const isShop = /hearth/i.test(name)
      const now = Date.now()
      const state = wantedState()
      const dayOf = (offsetDays: number) => dayKey(now + offsetDays * DAY)
      const meName = me?.name ?? (isAgency ? 'Iris Calloway' : isShop ? 'Nora Vance' : 'Alex Mercer')

      if (id === 'whatsapp') {
        // RFC-safe fictional 555-0100..0199 range.
        const phone = isAgency ? '+1 555 0142' : isShop ? '+1 555 0184' : '+1 555 0105'
        const address = t('Made up for this example', 'Chỉ có trong bản xem thử')

        if (path === '/sync') {
          extraSynced += 2
          return { synced: 2 }
        }
        if (path === '/pair') {
          return { ok: true, state: 'pairing' }
        }
        if (path === '/qr') {
          return { ok: true, state: 'pairing', active: true, text: `example-whatsapp-pair:${isAgency ? 'paper-moon' : isShop ? 'hearth-loam' : 'sample'}:01` }
        }
        if (path === '/status') {
          if (state === 'unconfigured') {
            return { configured: false, enabled: true, reachable: false, state: 'unconfigured', loggedIn: false, connected: false, sendEnabled: false, syncedCount: 0 } satisfies LinkStatusView
          }
          if (state === 'scan' || state === 'needs_qr' || state === 'pairing') {
            return { configured: true, enabled: true, reachable: true, state: 'needs_qr', loggedIn: false, connected: false, sendEnabled: false, address, syncedCount: 0 } satisfies LinkStatusView
          }
          if (state === 'unreachable') {
            return { configured: true, enabled: true, reachable: false, state: 'unreachable', loggedIn: false, connected: false, sendEnabled: false, address, unreachableSince: now - 47 * MINUTE, lastSyncAt: now - 52 * MINUTE, lastError: 'Connection refused', syncedCount: 14 } satisfies LinkStatusView
          }
          const readOnly = state === 'readonly'
          return {
            configured: true,
            enabled: true,
            reachable: true,
            state: 'connected',
            loggedIn: true,
            connected: true,
            sendEnabled: !readOnly,
            phone,
            since: now - 4 * DAY,
            todayCount: (isAgency ? 19 : 14) + extraSynced,
            lastMessageAt: now - (extraSynced ? MINUTE : 8 * MINUTE),
            address,
            counts: { chats: isAgency ? 31 : 23, messages: (isAgency ? 612 : 418) + extraSynced, unread: 3 },
            lastSyncAt: now - 2 * MINUTE,
            syncedCount: (isAgency ? 19 : 14) + extraSynced,
          } satisfies LinkStatusView
        }
      }

      if (id === 'client-desk' && path === '/status') {
        // A made-up business has no page of its own out on the web, so it offers no link to one.
        if (state === 'unconfigured') {
          return { configured: false, enabled: true, reachable: false } satisfies ClientDeskStatus
        }
        if (state === 'unreachable') {
          return { configured: true, enabled: true, reachable: false, unreachableSince: now - 35 * MINUTE, error: 'HTTP 502' } satisfies ClientDeskStatus
        }
        const items = isAgency
          ? [
              { id: 'cd-1', title: t('Approve studio lighting plan for Friday', 'Duyệt sơ đồ ánh sáng phòng quay thứ Sáu'), stage: 'you', note: t('Waiting on your choice between warm and daylight rigs.', 'Đang chờ bạn chọn giữa đèn ấm và đèn ánh sáng ngày.') },
              { id: 'cd-2', title: t('Review spring showcase run sheet', 'Xem lại kịch bản buổi diễn mùa xuân'), stage: 'check', note: t('Ready on the preview link for a final read-through.', 'Đã sẵn sàng trên liên kết xem trước để duyệt lần cuối.') },
              { id: 'cd-3', title: t('Cut three vertical trailer clips', 'Cắt ba đoạn giới thiệu dọc'), stage: 'doing', note: t('Sound mix underway in Studio 2.', 'Đang hoàn thiện âm thanh tại phòng quay 2.') },
              { id: 'cd-4', title: t('Press kit portraits', 'Bộ ảnh hồ sơ truyền thông'), stage: 'got', note: t('Received all twelve raw selects.', 'Đã nhận đủ mười hai ảnh gốc.') },
              { id: 'cd-5', title: t('Confirm host call times', 'Chốt giờ có mặt của người dẫn'), stage: 'done', note: t('Sent to all six hosts.', 'Đã gửi cho cả sáu người dẫn.'), updatedAt: now - 3 * HOUR },
              { id: 'cd-6', title: t('Book rehearsal room', 'Đặt phòng tập duyệt'), stage: 'done', note: t('Lantern Yard Studio 1 held all Thursday.', 'Đã giữ phòng quay 1 cả ngày thứ Năm.'), updatedAt: now - DAY },
              { id: 'cd-7', title: t('Sign talent release forms', 'Ký giấy phép hình ảnh nghệ sĩ'), stage: 'done', updatedAt: now - 2 * DAY },
            ]
          : [
              { id: 'cd-1', title: t('Choose oak finish for the round dining table', 'Chọn lớp phủ gỗ sồi cho bàn ăn tròn'), stage: 'you', note: t('Two oil samples are waiting at the Quayside desk.', 'Hai mẫu dầu phủ đang chờ tại quầy Quayside.') },
              { id: 'cd-2', title: t('Check the new Quayside window layout', 'Xem bố cục trưng bày cửa sổ Quayside mới'), stage: 'check', note: t('Photos uploaded this morning.', 'Ảnh đã tải lên sáng nay.') },
              { id: 'cd-3', title: t('Print woven care cards for linen throws', 'In thẻ hướng dẫn giặt cho khăn phủ vải lanh'), stage: 'doing', note: t('At the local printer until Thursday.', 'Đang in tại xưởng đến thứ Năm.') },
              { id: 'cd-4', title: t('Confirm winter rug delivery window', 'Chốt khung giờ giao thảm mùa đông'), stage: 'done', note: t('Booked for Tuesday morning.', 'Đã hẹn sáng thứ Ba.'), updatedAt: now - 4 * HOUR },
              { id: 'cd-5', title: t('Update counter receipt footer', 'Cập nhật chân hoá đơn tại quầy'), stage: 'done', updatedAt: now - DAY },
            ]
        const counts = { you: 0, check: 0, doing: 0, got: 0, done: 0 }
        for (const one of items) counts[one.stage as keyof typeof counts] += 1
        return {
          configured: true,
          enabled: true,
          reachable: true,
          mode: 'feed',
          title: isAgency ? t('Paper Moon · Spring Showcase', 'Paper Moon · Buổi diễn mùa xuân') : isShop ? t('Hearth & Loam · Quayside Refit', 'Hearth & Loam · Sửa sang Quayside') : `${name} · ${t('Client page', 'Trang khách hàng')}`,
          items,
          counts,
          answerCount: isAgency ? 6 : 4,
          openedAt: now - 22 * MINUTE,
        } satisfies ClientDeskStatus
      }

      if (id === 'task-os' && path === '/status') {
        const houseId = isAgency ? 'paper-moon' : isShop ? 'hearth-loam' : 'sample-house'
        const address = t('Made up for this example', 'Chỉ có trong bản xem thử')
        if (state === 'unconfigured') {
          return { configured: false, enabled: true, reachable: false } satisfies TaskOsStatus
        }
        if (state === 'unreachable') {
          return { configured: true, enabled: true, reachable: false, mode: 'serve', address, houseId, houseName: name, unreachableSince: now - 28 * MINUTE, error: 'Connection refused' } satisfies TaskOsStatus
        }
        const teammate = isAgency ? 'Mateo Rossi' : isShop ? 'Idris Okafor' : 'Sam Taylor'
        const items = isAgency
          ? [
              { id: 'T-41', title: t('Confirm studio lighting quote before rehearsal', 'Chốt báo giá ánh sáng phòng quay trước buổi tập'), state: 'you', priority: 'P1', due: dayOf(-2), who: meName, yours: t('Sign off the supplier figure', 'Duyệt mức giá nhà cung cấp') },
              { id: 'T-42', title: t('Send revised call sheet to evening producers', 'Gửi lịch gọi ca mới cho đạo diễn ca tối'), state: 'review', priority: 'P1', due: dayOf(-1), who: meName, why: t('Two time slots moved by thirty minutes', 'Hai khung giờ dời ba mươi phút') },
              { id: 'T-43', title: t('Sign off spring brand brief', 'Duyệt bản tóm tắt nhãn hàng mùa xuân'), state: 'you', priority: 'P2', due: dayOf(1), who: meName, yours: t('Confirm deliverable list', 'Xác nhận danh sách hạng mục') },
              { id: 'T-44', title: t('Check backup wireless mic pack', 'Kiểm tra bộ micro không dây dự phòng'), state: 'moving', priority: 'P2', due: dayOf(2), who: meName },
              { id: 'T-45', title: t('Waiting on venue power diagram', 'Chờ sơ đồ điện của địa điểm'), state: 'blocked', priority: 'P1', due: dayOf(3), who: teammate, why: t('Venue manager replies tomorrow morning', 'Quản lý địa điểm trả lời sáng mai') },
              { id: 'T-46', title: t('Prepare monthly talent payout summary', 'Chuẩn bị bảng tổng hợp chi trả nghệ sĩ tháng này'), state: 'ready', priority: 'P2', due: dayOf(4), who: meName },
            ]
          : [
              { id: 'T-11', title: t('Confirm oak dining table supplier lead time', 'Chốt thời gian giao bàn gỗ sồi với nhà cung cấp'), state: 'you', priority: 'P1', due: dayOf(-2), who: meName, yours: t('Approve the six-week date', 'Duyệt hẹn sáu tuần') },
              { id: 'T-12', title: t('Check card reader replacement for Counter 2', 'Kiểm tra máy quẹt thẻ thay thế cho quầy 2'), state: 'review', priority: 'P1', due: dayOf(-1), who: meName },
              { id: 'T-13', title: t('Approve autumn window display budget', 'Duyệt ngân sách trưng bày cửa sổ mùa thu'), state: 'you', priority: 'P2', due: dayOf(1), who: meName },
              { id: 'T-14', title: t('Re-count linen throws in back store', 'Kiểm lại số lượng khăn phủ vải lanh trong kho'), state: 'moving', priority: 'P2', due: dayOf(2), who: meName },
              { id: 'T-15', title: t('Hold Quayside delivery van booking', 'Giữ lịch xe giao hàng Quayside'), state: 'ready', priority: 'P2', due: dayOf(3), who: teammate },
            ]
        const counts = { you: 0, review: 0, blocked: 0, triage: 0, lost: 0, ready: 0, moving: 0 }
        for (const one of items) if (one.state in counts) counts[one.state as keyof typeof counts] += 1
        return {
          configured: true,
          enabled: true,
          reachable: true,
          mode: 'serve',
          address,
          houseId,
          houseName: name,
          counts,
          doneThisWeek: isAgency ? 9 : 6,
          items,
        } satisfies TaskOsStatus
      }

      if (id === 'haravan' && path === '/status') return { ready: true, since: new Date(now - 40 * DAY).toISOString(), fetches: true, tells: true, path: '/in/haravan/example' } satisfies HaravanStatus

      throw new Error(`Unknown stand-in path: ${id}${path}`)
    },
  }
}
