// A plan that fits any business from its first day: five kinds of finished work every workflow has, small caps on what is
// easy to repeat, a three-day rhythm, four quests, fourteen badges and a ladder for time with the business. An owner
// changes names and numbers; `starterPlan({ ... })` takes anything of GamePlan over these.
import type { BadgeRule, GamePlan, LadderStep, PointRule, QuestRule } from './engine.ts'

type Words = readonly [vi: string, en: string]
export type StarterRule = 'finish' | 'forward' | 'decide' | 'add' | 'thanks'

export function starterPlan({ locale = 'en', zone = 'UTC', ...over }: { locale?: 'vi' | 'en'; zone?: string } & Partial<Omit<GamePlan, 'zone'>> = {}): GamePlan {
  const t = ([vi, en]: Words) => (locale === 'vi' ? vi : en)
  const rule = (id: StarterRule, name: Words, points: number, dayCap: number): PointRule => ({ id, name: t(name), points, dayCap })
  const quest = (id: string, name: Words, rules: StarterRule[], need: number, per: QuestRule['per'], points: number, mark: string): QuestRule => ({ id, name: t(name), rules, need, per, points, mark })
  const badge = (id: string, name: Words, why: Words, counts: BadgeRule['counts'], need: number, look: Pick<BadgeRule, 'shape' | 'mark' | 'tone' | 'tier'>): BadgeRule => ({ id, name: t(name), why: t(why), counts, need, ...look })
  const step = (id: string, name: Words, after: LadderStep['after'], gives: Words, look: Pick<LadderStep, 'shape' | 'mark' | 'tone' | 'tier'>): LadderStep => ({ id, name: t(name), after, gives: t(gives), ...look })
  const done = { rules: ['finish'] }, yes = { rules: ['decide'] }, kind = { rules: ['thanks'] }
  return {
    zone, workDays: [1, 2, 3, 4, 5], level: { first: 60, grow: 1.25 }, rhythm: 3,
    rules: [
      rule('finish', ['Xong một việc', 'Work finished'], 10, 100),
      rule('forward', ['Đưa việc đi tiếp', 'Work moved on'], 3, 30),
      rule('decide', ['Trả lời một yêu cầu', 'A request answered'], 5, 40),
      rule('add', ['Ghi việc mới', 'New work written down'], 2, 10),
      rule('thanks', ['Cảm ơn đồng nghiệp', 'A colleague thanked'], 4, 8),
    ],
    quests: [
      quest('day-3', ['Đưa ba việc đi tiếp hôm nay', 'Move three things on today'], ['forward', 'finish'], 3, 'day', 10, 'bolt'),
      quest('week-5', ['Xong năm việc tuần này', 'Finish five this week'], ['finish'], 5, 'week', 30, 'target'),
      quest('week-thanks', ['Cảm ơn một người tuần này', 'Thank someone this week'], ['thanks'], 1, 'week', 10, 'heart'),
      quest('month-25', ['Xong hai mươi lăm việc tháng này', 'Finish twenty-five this month'], ['finish'], 25, 'month', 120, 'mountain'),
    ],
    badges: [
      badge('first', ['Việc đầu tiên', 'First one done'], ['Xong một việc', 'Finish one piece of work'], done, 1, { shape: 'circle', mark: 'check', tone: 'ok' }),
      badge('ten', ['Mười việc', 'Ten done'], ['Xong mười việc', 'Finish ten'], done, 10, { shape: 'hex', mark: '10', tone: 'bronze' }),
      badge('fifty', ['Năm mươi việc', 'Fifty done'], ['Xong năm mươi việc', 'Finish fifty'], done, 50, { shape: 'hex', mark: '50', tone: 'silver', tier: 2 }),
      badge('two-hundred', ['Hai trăm việc', 'Two hundred done'], ['Xong hai trăm việc', 'Finish two hundred'], done, 200, { shape: 'hex', mark: '200', tone: 'gold', tier: 4 }),
      badge('weeks-2', ['Hai tuần đều', 'Two steady weeks'], ['Giữ nhịp hai tuần liền', 'Keep the rhythm two weeks in a row'], 'weeks', 2, { shape: 'shield', mark: 'flame', tone: 'bronze' }),
      badge('weeks-6', ['Sáu tuần đều', 'Six steady weeks'], ['Giữ nhịp sáu tuần liền', 'Keep the rhythm six weeks in a row'], 'weeks', 6, { shape: 'shield', mark: 'flame', tone: 'silver', tier: 2 }),
      badge('weeks-13', ['Một quý đều', 'A steady quarter'], ['Giữ nhịp mười ba tuần liền', 'Keep the rhythm thirteen weeks in a row'], 'weeks', 13, { shape: 'shield', mark: 'flame', tone: 'gold', tier: 4 }),
      badge('clear', ['Trả lời nhanh', 'Quick answers'], ['Trả lời mười yêu cầu', 'Answer ten requests'], yes, 10, { shape: 'diamond', mark: 'bolt', tone: 'info' }),
      badge('steady-hand', ['Vững tay', 'Steady hand'], ['Trả lời năm mươi yêu cầu', 'Answer fifty requests'], yes, 50, { shape: 'diamond', mark: 'scale', tone: 'violet', tier: 3 }),
      badge('kind', ['Người tử tế', 'Good colleague'], ['Cảm ơn năm lần', 'Say thank you five times'], kind, 5, { shape: 'seal', mark: 'heart', tone: 'ruby' }),
      badge('level-5', ['Cấp 5', 'Level 5'], ['Lên cấp 5', 'Reach level 5'], 'level', 5, { shape: 'burst', mark: 'star', tone: 'action' }),
      badge('level-10', ['Cấp 10', 'Level 10'], ['Lên cấp 10', 'Reach level 10'], 'level', 10, { shape: 'burst', mark: 'crown', tone: 'violet', tier: 3 }),
      badge('thousand', ['Một nghìn điểm', 'A thousand points'], ['Được một nghìn điểm', 'Get a thousand points'], 'points', 1000, { shape: 'star', mark: 'spark', tone: 'gold' }),
      badge('five-thousand', ['Năm nghìn điểm', 'Five thousand points'], ['Được năm nghìn điểm', 'Get five thousand points'], 'points', 5000, { shape: 'star', mark: 'gem', tone: 'platinum', tier: 5 }),
    ],
    ladder: [
      step('w2', ['Hai tuần', 'Two weeks'], { days: 14 }, ['Bữa trưa cùng cả đội', 'Team lunch'], { shape: 'circle', mark: 'leaf', tone: 'ok' }),
      step('m1', ['Một tháng', 'One month'], { months: 1 }, ['Bộ đồ làm việc riêng', 'Your own kit'], { shape: 'circle', mark: '1', tone: 'bronze' }),
      step('m2', ['Hai tháng', 'Two months'], { months: 2 }, ['Một buổi học tự chọn', 'A course you choose'], { shape: 'circle', mark: 'book', tone: 'bronze', tier: 2 }),
      step('m3', ['Ba tháng', 'Three months'], { months: 3 }, ['Thêm một ngày nghỉ', 'An extra day off'], { shape: 'shield', mark: 'sun', tone: 'silver' }),
      step('m6', ['Nửa năm', 'Half a year'], { months: 6 }, ['Quỹ nâng cấp chỗ làm', 'A budget for your desk'], { shape: 'shield', mark: 'rocket', tone: 'silver', tier: 3 }),
      step('y1', ['Một năm', 'One year'], { months: 12 }, ['Chuyến đi hai ngày', 'A two-day trip'], { shape: 'hex', mark: 'mountain', tone: 'gold', tier: 4 }),
      step('y2', ['Hai năm', 'Two years'], { months: 24 }, ['Một tháng làm từ nơi bạn thích', 'A month working from anywhere'], { shape: 'hex', mark: 'crown', tone: 'platinum', tier: 4 }),
      step('y3', ['Ba năm', 'Three years'], { months: 36 }, ['Kỳ nghỉ dài có lương', 'A paid long leave'], { shape: 'hex', mark: 'gem', tone: 'violet', tier: 5 }),
    ],
    ...over,
  }
}
