// origin: siso build. Two ways of working for Paper Moon ("A new artist joins", "A complaint about a show") with four cases under way (one stuck) and one finished.
import type { Case, CaseDeed, Flow, Held } from '../../base/model.ts'
import type { Agency } from './open.ts'

const HOUR = 3_600_000
type Did = [who: string, hoursAgo: number, did: CaseDeed['did'], step: number, given?: unknown[] | string, to?: string]

export function flowOf({ now, t }: Agency): Held {
  const ago = (hours: number) => now - hours * HOUR

  const joinFlow: Flow = {
    id: 'ag-flow-join',
    name: t('A new artist joins', 'Nghệ sĩ mới gia nhập'),
    icon: 'UserPlus:action',
    order: 1,
    line: t('From signed agreement to first studio slot on the rota', 'Từ lúc ký thoả thuận đến buổi quay đầu tiên trên lịch'),
    opens: [],
    by: 'iris',
    at: ago(720),
    steps: [
      {
        id: 'agree',
        words: t('Agreement and split signed', 'Ký thoả thuận và mức chia'),
        who: ['bruno', 'oscar'],
        hours: 24,
        fill: [
          { id: 'stage', words: t('Stage name', 'Nghệ danh'), ask: 'words' },
          { id: 'split', words: t('Artist share', 'Phần chia nghệ sĩ'), ask: 'number', unit: '%', least: 50, most: 90 },
        ],
      },
      {
        id: 'photos',
        words: t('Portraits and short bio ready', 'Ảnh chân dung và giới thiệu ngắn'),
        who: ['clara', 'hugo'],
        hours: 48,
        fill: [
          { id: 'bio', words: t('One-line intro', 'Câu giới thiệu ngắn'), ask: 'words' },
          { id: 'rights', words: t('Photo rights signed', 'Đã ký quyền sử dụng ảnh'), ask: 'tick' },
        ],
      },
      {
        id: 'desk',
        words: t('Desk voice note and boundaries', 'Giọng điệu bàn trực và giới hạn'),
        who: ['rosa', 'grace'],
        hours: 48,
        beside: true,
        fill: [
          { id: 'tone', words: t('How the desk speaks for them', 'Cách bàn trực trả lời thay'), ask: 'words' },
        ],
      },
      {
        id: 'yes',
        words: t('Owner sign-off before going live', 'Chủ công ty duyệt trước khi lên sóng'),
        who: ['*owners'],
        hours: 12,
        yes: true,
        fill: [],
      },
      {
        id: 'first',
        words: t('First studio slot and welcome note', 'Xếp buổi quay đầu và gửi lời chào'),
        who: ['mateo', 'oscar'],
        hours: 24,
        fill: [
          { id: 'slot', words: t('First session date', 'Ngày buổi quay đầu'), ask: 'words' },
          { id: 'sent', words: t('Welcome sent to artist', 'Đã gửi lời chào tới nghệ sĩ'), ask: 'tick' },
        ],
      },
    ],
  }

  const complaintFlow: Flow = {
    id: 'ag-flow-complaint',
    name: t('A complaint about a show', 'Phản hồi về một buổi diễn'),
    icon: 'TriangleAlert:warn',
    order: 2,
    line: t('Log what happened, check the recording, approve any make-good, and answer the guest', 'Ghi sự việc, kiểm tra bản quay, duyệt đền bù nếu có và trả lời khách'),
    opens: [],
    by: 'iris',
    at: ago(720),
    steps: [
      {
        id: 'log',
        words: t('Write down what happened', 'Ghi lại sự việc'),
        who: ['rosa', 'tariq', 'mina', 'lucas', 'petra'],
        hours: 4,
        fill: [
          { id: 'guest', words: t('Guest or partner name', 'Tên khách hoặc đối tác'), ask: 'words' },
          { id: 'what', words: t('What went wrong', 'Điều gì xảy ra'), ask: 'words' },
        ],
      },
      {
        id: 'check',
        words: t('Check the recording and run sheet', 'Kiểm tra bản quay và kịch bản'),
        who: ['mateo', 'june', 'kofi', 'elsa'],
        hours: 12,
        fill: [
          { id: 'found', words: t('What we found', 'Kết quả kiểm tra'), ask: 'words' },
          {
            id: 'fix',
            words: t('Proposed next step', 'Hướng xử lý đề xuất'),
            ask: 'choice',
            choices: [
              t('Apology and free seat', 'Xin lỗi và tặng suất'),
              t('Part refund', 'Hoàn một phần'),
              t('Full refund', 'Hoàn toàn bộ'),
              t('No fault found', 'Không có lỗi'),
            ],
          },
        ],
      },
      {
        id: 'approve',
        words: t('Approve refund or make-good', 'Duyệt hoàn tiền hoặc bù suất'),
        who: ['*owners'],
        hours: 8,
        yes: true,
        fill: [],
      },
      {
        id: 'reply',
        words: t('Answer the guest and close', 'Trả lời khách và khép hồ sơ'),
        who: ['rosa', 'oscar'],
        hours: 6,
        fill: [
          { id: 'sent', words: t('Reply sent to guest', 'Đã gửi phản hồi cho khách'), ask: 'tick' },
        ],
      },
    ],
  }

  const flow: Flow[] = [joinFlow, complaintFlow]
  const cases: Case[] = []

  const add = (id: string, of: Flow, name: string, by: string, begunHoursAgo: number, happened: Did[]) => {
    const trail = happened.map(([who, hours, did, stepIdx, given, to], n): CaseDeed => {
      const step = of.steps[stepIdx]!
      const at = ago(hours)
      return {
        id: `${id}-d${n + 1}`,
        did,
        ...(did === 'stop' ? {} : { step: step.id }),
        by: who,
        at,
        ...(to ? { to } : {}),
        ...(typeof given === 'string'
          ? { why: given }
          : given
            ? {
                answers: Object.fromEntries(
                  given.flatMap((value, k) =>
                    value === undefined || !step.fill[k] ? [] : [[step.fill[k]!.id, { value, by: who, at }]],
                  ),
                ),
              }
            : {}),
      }
    })
    cases.push({
      id,
      flow: of.id,
      name,
      steps: of.steps,
      trail,
      by,
      made: ago(begunHoursAgo),
      at: trail.at(-1)?.at ?? ago(begunHoursAgo),
    })
  }

  // 1. Under way — parallel stage: desk voice done, portraits taken by Hugo
  add(
    'ag-case-ines',
    joinFlow,
    t('Ines Duarte — speaker onboarding', 'Ines Duarte — đón diễn giả mới'),
    'grace',
    28,
    [
      ['bruno', 24, 'done', 0, ['Ines Duarte', 70]],
      ['grace', 8, 'done', 2, [t('Calm, direct replies in English or Portuguese; no late-night holds.', 'Trả lời điềm tĩnh, rõ ràng bằng tiếng Anh hoặc Bồ Đào Nha; không xếp suất khuya.')]],
      ['hugo', 4, 'take', 1],
    ],
  )

  // 2. Under way — waiting for owner sign-off (Iris's move)
  add(
    'ag-case-nova',
    joinFlow,
    t('Nova Reyes — model onboarding', 'Nova Reyes — đón người mẫu mới'),
    'oscar',
    52,
    [
      ['oscar', 46, 'done', 0, ['Nova Reyes', 70]],
      ['clara', 18, 'done', 1, [t('Editorial and live host based in Valencia.', 'Người mẫu ảnh và dẫn trực tiếp tại Valencia.'), true]],
      ['rosa', 10, 'done', 2, [t('Bright, two sentences at most; never share hotel or home city.', 'Vui tươi, tối đa hai câu; không chia sẻ khách sạn hay nơi ở.')]],
    ],
  )

  // 3. Under way — STUCK / LATE (past the 12-hour SLA by 26 hours, handed over to Elsa for raw audio)
  add(
    'ag-case-audio',
    complaintFlow,
    t('Sound drop in acoustic night set', 'Mất tiếng giữa đêm nhạc acoustic'),
    'lucas',
    40,
    [
      [
        'lucas',
        38,
        'done',
        0,
        [
          'Maren Lindholm',
          t('Audio cut out for four minutes during the second half of the stream.', 'Âm thanh bị ngắt bốn phút ở nửa sau buổi phát trực tiếp.'),
        ],
      ],
      ['june', 30, 'take', 1],
      [
        'june',
        20,
        'hand',
        1,
        t('Needs the raw desk recording from Studio 2 before we decide on a refund.', 'Cần bản thu gốc từ bàn âm thanh Phòng quay 2 trước khi chốt hoàn tiền.'),
        'elsa',
      ],
    ],
  )

  // 4. Under way — fresh complaint, Kofi checking
  add(
    'ag-case-ticket',
    complaintFlow,
    t('Double charge on Night Owl listener pass', 'Thu trùng tiền thẻ thính giả Night Owl'),
    'rosa',
    5,
    [
      [
        'rosa',
        4,
        'done',
        0,
        [
          'Ruben Falk',
          t('Charged twice for the monthly listener card during midnight broadcast.', 'Bị trừ tiền hai lần cho thẻ thính giả tháng trong buổi phát nửa đêm.'),
        ],
      ],
      ['kofi', 2, 'take', 1],
    ],
  )

  // 5. Ended — completed complaint so the Ended tab also has a real record
  add(
    'ag-case-friday',
    complaintFlow,
    t('Late start on Friday makers showcase', 'Bắt đầu trễ ở buổi giới thiệu thứ Sáu'),
    'mina',
    76,
    [
      [
        'mina',
        75,
        'done',
        0,
        [
          'Jonas Lind',
          t('Stream opened six minutes late and missed the opening song.', 'Buổi phát mở trễ sáu phút và bỏ lỡ bài mở màn.'),
        ],
      ],
      [
        'mateo',
        66,
        'done',
        1,
        [
          t('Confirmed a loose XLR plug delayed count-in by 6 minutes; plug replaced.', 'Xác nhận lỏng đầu cắm XLR làm trễ 6 phút; đã thay đầu cắm mới.'),
          t('Apology and free seat', 'Xin lỗi và tặng suất'),
        ],
      ],
      ['iris', 58, 'yes', 2],
      ['oscar', 50, 'done', 3, [true]],
    ],
  )

  return { flow, case: cases }
}
