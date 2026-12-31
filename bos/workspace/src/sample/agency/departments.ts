// origin: siso build. The six departments of the made-up Paper Moon talent agency, seeded as a real working day (asks, tasks, weekly goals and wins).
import type { Amend, Bill, Checklist, Department, Doc, Goal, Held, Leave, Person, Pitch, Round, Row, Table, Thanks, Thread, Turn } from '../../base/model.ts'
import type { Agency } from './open.ts'

const DEPT_OF_PERSON: Record<string, string> = {
  // Shows
  mateo: 'shows', june: 'shows', kofi: 'shows', elsa: 'shows', cue: 'shows',
  // Outreach
  dara: 'outreach', nils: 'outreach', amina: 'outreach', viktor: 'outreach', scout: 'outreach',
  // Booking desk
  rosa: 'desk', tariq: 'desk', mina: 'desk', lucas: 'desk', petra: 'desk', sami: 'desk', echo: 'desk',
  // Content
  clara: 'content', hugo: 'content', leila: 'content', reel: 'content',
  // Talent care
  oscar: 'care', grace: 'care',
  // Money and people
  iris: 'office', bruno: 'office', yara: 'office', penny: 'office',
}

/** Real weekly counts for the last 6 weeks (oldest -> this week) so every department shows a real sparkline and delta. */
const WEEKLY_SERIES: {
  dept: string
  en: string
  vi: string
  target: number
  counts: number[]
  who: string
}[] = [
  { dept: 'shows', en: 'Shows held', vi: 'Buổi diễn đã chạy', target: 20, counts: [11, 13, 12, 15, 14, 18], who: 'mateo' },
  { dept: 'outreach', en: 'People written to', vi: 'Người đã liên hệ', target: 60, counts: [38, 42, 40, 48, 44, 52], who: 'dara' },
  { dept: 'desk', en: 'Answers given', vi: 'Lượt trả lời khách', target: 160, counts: [112, 124, 118, 136, 128, 149], who: 'rosa' },
  { dept: 'content', en: 'Clips published', vi: 'Clip đã đăng', target: 14, counts: [7, 9, 8, 10, 9, 12], who: 'clara' },
  { dept: 'care', en: 'Check-ins held', vi: 'Lượt hỏi thăm', target: 12, counts: [6, 8, 7, 9, 8, 10], who: 'oscar' },
  { dept: 'office', en: 'Bills cleared', vi: 'Hoá đơn đã xử lý', target: 16, counts: [10, 12, 11, 14, 13, 15], who: 'bruno' },
]

export function departmentsOf(a: Agency): Held {
  const { now, at, on, t, people, held, currency } = a
  const made = at(-14, 9)

  // 1. Six departments linked to their real weekly goals
  const depts: Department[] = [
    {
      id: 'shows',
      name: t('Shows', 'Buổi diễn'),
      line: t('Live rooms, schedules, and studio gear', 'Phòng quay, lịch phát và thiết bị'),
      mark: 'story',
      tone: 'warn',
      head: 'mateo',
      teams: [t('Shows', 'Buổi diễn')],
      people: ['mateo', 'june', 'kofi', 'elsa', 'cue'],
      menu: [{ id: 'rota' }, { id: 'time' }, { id: 'checks' }, { id: 'flow' }, { id: 'daily' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-shows',
      room: 'streaming-studio',
      order: 0,
      by: 'iris',
      at: made,
    },
    {
      id: 'outreach',
      name: t('Outreach', 'Tìm người mới'),
      line: t('Finding new talent and brand partners', 'Tìm nghệ sĩ mới và đối tác nhãn hàng'),
      mark: 'calls',
      tone: 'info',
      head: 'dara',
      teams: [t('Outreach', 'Tìm người mới')],
      people: ['dara', 'nils', 'amina', 'viktor', 'scout'],
      menu: [{ id: 'calls' }, { id: 'inbox' }, { id: 'posts' }, { id: 'marketing' }, { id: 'outside' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-outreach',
      room: 'outreach',
      order: 1,
      by: 'iris',
      at: made,
    },
    {
      id: 'desk',
      name: t('Booking desk', 'Bàn đặt lịch'),
      line: t('Replies to every booking and guest enquiry', 'Trả lời mọi yêu cầu đặt lịch và câu hỏi của khách'),
      mark: 'talk',
      tone: 'action',
      head: 'rosa',
      teams: [t('Booking desk', 'Bàn đặt lịch')],
      people: ['rosa', 'tariq', 'mina', 'lucas', 'petra', 'sami', 'echo'],
      menu: [{ id: 'inbox' }, { id: 'rota' }, { id: 'time' }, { id: 'ways' }, { id: 'daily' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-desk',
      room: 'support-desk',
      order: 2,
      by: 'iris',
      at: made,
    },
    {
      id: 'content',
      name: t('Content', 'Nội dung'),
      line: t('Clips, captions, and the posting calendar', 'Clip, lời dẫn và lịch đăng bài'),
      mark: 'posts',
      tone: 'info',
      head: 'clara',
      teams: [t('Content', 'Nội dung')],
      people: ['clara', 'hugo', 'leila', 'reel'],
      menu: [{ id: 'posts' }, { id: 'boards' }, { id: 'files' }, { id: 'marketing' }, { id: 'words' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-content',
      room: 'editing-suite',
      order: 3,
      by: 'iris',
      at: made,
    },
    {
      id: 'care',
      name: t('Talent care', 'Chăm sóc nghệ sĩ'),
      line: t('Check-ins, guides, and healthy pacing', 'Hỏi thăm, sổ tay và nhịp làm việc bền vững'),
      mark: 'people',
      tone: 'ok',
      head: 'oscar',
      teams: [t('Talent care', 'Chăm sóc nghệ sĩ')],
      people: ['oscar', 'grace'],
      menu: [{ id: 'people' }, { id: 'ways' }, { id: 'time' }, { id: 'wins' }, { id: 'checks' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-care',
      room: 'people-office',
      order: 4,
      by: 'iris',
      at: made,
    },
    {
      id: 'office',
      name: t('Money and people', 'Tiền và nhân sự'),
      line: t('Payouts, contracts, hiring, and the whole view', 'Chi trả, hợp đồng, tuyển dụng và bức tranh chung'),
      mark: 'money',
      tone: 'ok',
      head: 'iris',
      teams: [t('Office', 'Văn phòng')],
      people: ['iris', 'bruno', 'yara', 'penny'],
      menu: [{ id: 'money' }, { id: 'pay' }, { id: 'profit' }, { id: 'yes' }, { id: 'people' }, { id: 'numbers' }],
      home: ['on', 'asks', 'late', 'figure', 'goals', 'wins'],
      figure: 'goal:ag-goal-office',
      room: 'bookkeeping',
      order: 5,
      by: 'iris',
      at: made,
    },
  ]

  const assigned: Person[] = people
    .filter((one) => DEPT_OF_PERSON[one.id])
    .map((one) => ({ ...one, dept: DEPT_OF_PERSON[one.id] }))

  // 2. Real activity table + 6 weeks of rows + weekly goals
  const activityTable: Table = {
    id: 'ag-activity',
    name: t('Weekly output', 'Kết quả theo tuần'),
    one: t('Entry', 'Mục'),
    icon: 'ChartNoAxesCombined',
    order: 2,
    by: 'iris',
    at: made,
    fields: [
      { id: 'name', name: t('Entry', 'Mục'), type: 'text' },
      { id: 'dept', name: t('Department', 'Phòng ban'), type: 'choice', options: depts.map((d) => ({ id: d.id, label: d.name, tone: d.tone })) },
      { id: 'count', name: t('Count', 'Số lượng'), type: 'number' },
      { id: 'on', name: t('Date', 'Ngày'), type: 'date' },
      { id: 'who', name: t('Owner', 'Phụ trách'), type: 'person' },
    ],
    views: [],
  }

  const activityRows: Row[] = []
  const goals: Goal[] = []
  let rowOrder = 1

  for (const item of WEEKLY_SERIES) {
    // Seed 6 weekly records ending in this week (offset -35, -28, -21, -14, -7, 0 days)
    item.counts.forEach((value, idx) => {
      const daysBack = (item.counts.length - 1 - idx) * 7
      activityRows.push({
        id: `ag-act-${item.dept}-${idx + 1}`,
        table: activityTable.id,
        order: rowOrder++,
        by: item.who,
        at: at(-daysBack, 11),
        made: at(-daysBack, 11),
        values: {
          name: `${t(item.en, item.vi)} · ${on(-daysBack)}`,
          dept: item.dept,
          count: value,
          on: on(-daysBack),
          who: [item.who],
        },
      } as Row)
    })

    goals.push({
      id: `ag-goal-${item.dept}`,
      name: t(item.en, item.vi),
      ask: {
        of: 'table',
        table: activityTable.id,
        figure: 'count',
        date: 'on',
        tests: [{ field: 'dept', is: 'is', value: item.dept }],
      },
      from: on(-6),
      every: 'week',
      start: 0,
      to: item.target,
      who: item.who,
      by: 'iris',
      at: made,
    })
  }

  // 3. A task of each department in the main Tasks table: two are late, the others are in time
  const tasksTable = held.table?.[0]
  const stateFieldId = tasksTable?.fields.find((f) => f.type === 'choice')?.id ?? 'state'
  const lateRows: Row[] = tasksTable ? [
    ['ag-due-shows', 'Test backup mic on Studio 2', 'Thử micro dự phòng ở phòng quay 2', 'mateo', 1],
    ['ag-due-outreach', 'Send follow-up list to spring brand', 'Gửi danh sách theo dõi cho nhãn hàng mùa xuân', 'nils', -1],
    ['ag-due-desk', 'Update night handover reply template', 'Cập nhật mẫu tin bàn giao ca đêm', 'tariq', -2],
    ['ag-due-content', 'Deliver portrait thumbnail for Friday clip', 'Giao ảnh bìa dọc cho clip thứ Sáu', 'hugo', 0],
    ['ag-due-care', 'Book check-in call with new vocal talent', 'Đặt lịch hỏi thăm nghệ sĩ mới', 'oscar', 1],
    ['ag-due-office', 'Reconcile studio rental invoice from last week', 'Đối soát hoá đơn thuê phòng quay tuần trước', 'bruno', 2],
  ].map(([id, en, vi, who, dueDays], idx): Row => ({
    id: id as string,
    table: tasksTable.id,
    order: 20 + idx,
    by: 'iris',
    at: at((dueDays as number) - 3, 10),
    made: at((dueDays as number) - 3, 10),
    values: {
      name: t(en as string, vi as string),
      [stateFieldId]: 'doing',
      who: [who as string],
      due: on(dueDays as number),
    },
  }) as Row) : []

  // 4. Real asks for all 6 departments (visible directly to Iris, the owner)
  const leave: Leave[] = [
    {
      id: 'ag-leave-shows',
      who: 'mateo',
      from: on(2),
      until: on(2),
      kind: 'other',
      half: 'am',
      note: t('Sound check at partner venue', 'Kiểm tra âm thanh ở địa điểm đối tác'),
      state: 'asked',
      at: at(0, 8, 30),
    },
    {
      id: 'ag-leave-desk',
      who: 'rosa',
      from: on(5),
      until: on(6),
      kind: 'holiday',
      note: t('Family weekend away', 'Cuối tuần cùng gia đình'),
      state: 'asked',
      at: at(-1, 16),
    },
    {
      id: 'ag-leave-care',
      who: 'oscar',
      from: on(3),
      until: on(3),
      kind: 'holiday',
      half: 'pm',
      note: t('Afternoon off after late check-ins', 'Nghỉ chiều sau tuần hỏi thăm muộn'),
      state: 'asked',
      at: at(0, 9, 10),
    },
  ]

  const pitch: Pitch[] = [
    {
      id: 'ag-pitch-outreach',
      title: t('Spring brand collab teaser', 'Bài nhá hàng hợp tác nhãn hàng mùa xuân'),
      words: t('Three open spots left for our April live showcase. Write to us if your team wants a slot.', 'Còn ba suất cho buổi diễn trực tiếp tháng Tư. Nhắn mình nếu đội bạn muốn tham gia.'),
      form: 'post',
      theme: 'offer',
      when: `${on(2)}T14:00`,
      state: 'asks',
      to: [],
      by: 'dara',
      at: at(0, 9, 20),
    },
    {
      id: 'ag-pitch-content',
      title: t('Friday studio backstage clip', 'Clip hậu trường phòng quay thứ Sáu'),
      words: t('Sixty seconds inside Studio 2 before the lights come on.', 'Sáu mươi giây bên trong phòng quay 2 trước giờ lên đèn.'),
      form: 'short',
      theme: 'story',
      when: `${on(1)}T18:00`,
      state: 'asks',
      to: [],
      by: 'clara',
      at: at(0, 10, 5),
    },
  ]

  const thread: Thread[] = [
    {
      id: 'ag-thread-outreach',
      wire: 'web',
      who: { name: 'Nora Falk · Solstice Audio', handle: 'nora@solstice.example' },
      state: 'open',
      since: at(-1, 13),
      at: at(-1, 13),
      read: {},
      made: at(-1, 13),
    },
  ]
  const turn: Turn[] = [
    {
      id: 'ag-turn-outreach-1',
      thread: 'ag-thread-outreach',
      way: 'in',
      by: '',
      at: at(-1, 13),
      words: t('Would two of your evening hosts be free for a live product demo next Thursday?', 'Hai MC ca tối của bạn có rảnh làm buổi giới thiệu sản phẩm thứ Năm tuần sau không?'),
    },
  ]

  const doc: Doc[] = [
    {
      id: 'ag-doc-desk',
      parent: null,
      order: 1,
      title: t('Night shift handover guide', 'Hướng dẫn bàn giao ca đêm'),
      body: [{ type: 'p', text: t('Note any open VIP talks before signing off.', 'Ghi chú mọi cuộc trò chuyện khách quan trọng trước khi kết ca.') }],
      by: 'iris',
      at: at(-10, 9),
      made: at(-10, 9),
      way: t('Booking desk', 'Bàn đặt lịch'),
    },
  ]
  const amend: Amend[] = [
    {
      id: 'ag-amend-desk',
      doc: 'ag-doc-desk',
      title: t('Add 5-minute alert note', 'Thêm lưu ý nhắc sau 5 phút'),
      body: [{ type: 'p', text: t('Flag any talk waiting longer than five minutes for the morning lead.', 'Đánh dấu mọi tin nhắn chờ quá năm phút cho trưởng ca sáng.') }],
      note: t('Helps Tariq hand off clean notes.', 'Giúp Tariq bàn giao gọn hơn.'),
      by: 'rosa',
      at: at(0, 8, 45),
      from: at(-10, 9),
      state: 'open',
    },
  ]

  const list: Checklist[] = [
    {
      id: 'ag-check-care',
      name: t('Weekly talent check-in', 'Hỏi thăm nghệ sĩ hằng tuần'),
      icon: 'Heart',
      order: 1,
      repeat: { every: 'day' },
      start: on(-7),
      time: '17:00',
      who: ['oscar'],
      by: 'iris',
      at: made,
      steps: [
        { id: 'voice', words: t('Check vocal fatigue notes', 'Xem ghi chú sức khoẻ giọng nói'), ask: 'tick' },
        { id: 'load', words: t('Confirm max late shows this week', 'Chốt số buổi diễn muộn tối đa tuần này'), ask: 'tick' },
      ],
    },
  ]
  const round: Round[] = [
    {
      id: `ag-check-care.${on(0)}`,
      list: 'ag-check-care',
      day: on(0),
      who: 'oscar',
      steps: list[0]!.steps,
      answers: { voice: { value: true, by: 'oscar', at: at(0, 9, 30) } },
      at: at(0, 9, 30),
    },
  ]

  const bill: Bill[] = [
    {
      id: 'ag-bill-office',
      way: 'out',
      number: 'BILL-204',
      who: 'Lantern Lighting Ltd',
      lines: [{ id: 'l1', words: t('Studio 2 spare LED lamps (x2)', 'Bóng đèn LED dự phòng phòng quay 2 (x2)'), count: 2, price: 32000 }],
      tax: '0',
      currency,
      sent: on(-1),
      due: on(2),
      state: 'sent',
      by: 'bruno',
      at: at(-1, 15),
    },
  ]

  // 5. One real win of this week per department
  const thanks: Thanks[] = [
    { id: 'ag-win-shows', by: 'iris', to: ['elsa', 'mateo'], at: at(-1, 19), words: t('Studio 2 backup rig went live with zero drop', 'Dàn đèn dự phòng phòng quay 2 lên sóng mượt mà'), mark: 'rocket' },
    { id: 'ag-win-outreach', by: 'iris', to: ['dara', 'amina'], at: at(-2, 16), words: t('Six replies from the short intro note', 'Sáu phản hồi từ lá thư giới thiệu ngắn'), mark: 'spark' },
    { id: 'ag-win-desk', by: 'iris', to: ['rosa', 'tariq'], at: at(-1, 8), words: t('Every booking enquiry answered inside five minutes', 'Mọi yêu cầu đặt lịch đều được trả lời trong năm phút'), mark: 'bolt' },
    { id: 'ag-win-content', by: 'iris', to: ['clara', 'leila'], at: at(-2, 14), words: t('Friday showcase clip cut ahead of schedule', 'Clip buổi diễn thứ Sáu dựng xong sớm'), mark: 'star' },
    { id: 'ag-win-care', by: 'iris', to: ['oscar', 'grace'], at: at(-3, 11), words: t('Balanced late shows so nobody burned out', 'Cân đối lại các buổi diễn muộn để mọi người đỡ mệt'), mark: 'heart' },
    { id: 'ag-win-office', by: 'iris', to: ['bruno', 'yara'], at: at(-1, 17), words: t('Closed last week payouts two days early', 'Chốt chi trả tuần trước sớm hai ngày'), mark: 'crown' },
  ]

  return {
    department: depts,
    person: assigned,
    table: [activityTable],
    row: [...activityRows, ...lateRows],
    goal: goals,
    leave,
    pitch,
    thread,
    turn,
    doc,
    amend,
    list,
    round,
    bill,
    thanks,
  }
}
