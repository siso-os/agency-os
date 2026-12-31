// origin: siso build. How far a goal has come: its line, and what is to be expected of it. Small, since the first page of the day shows it too.
import type { Goal } from '../base/model.ts'
import { words } from '../base/words.ts'
import type { Standing } from './goals.ts'
import './numbers.css'

export const useN = words(
  { day: 'in seven days', week: 'this week', month: 'this month', now: 'now', vsday: 'on the seven before', vsweek: 'on the same days last week', vsmonth: 'on the same days last month', vsdays: 'on the {n} days before', vsyear: 'on the same days last year', agoday: 'on yesterday', agoweek: 'on a week ago', agomonth: 'on a month ago', none: 'Nothing here yet', gone: 'What this asked about is not here any more', hidden: 'Not here, or not for you to see', of: 'of', reached: 'Reached', onWay: 'On the way', slow: 'Not at this speed', yet: 'Not there yet', passed: 'Its day has passed', soon: 'Not begun yet', ends: 'ends at', by: 'by', left: 'day left|days left', last: 'last day', held: 'in a row', weeks: 'week in a row|weeks in a row', months: 'month in a row|months in a row', yours: 'What you see of it', average: 'on average' },
  { day: 'trong 7 ngày', week: 'tuần này', month: 'tháng này', now: 'lúc này', vsday: 'so với 7 ngày trước đó', vsweek: 'so với cùng kỳ tuần trước', vsmonth: 'so với cùng kỳ tháng trước', vsdays: 'so với {n} ngày trước đó', vsyear: 'so với cùng kỳ năm trước', agoday: 'so với hôm qua', agoweek: 'so với tuần trước', agomonth: 'so với tháng trước', none: 'Chưa có gì', gone: 'Dữ liệu của thẻ này không còn nữa', hidden: 'Không còn nữa, hoặc bạn không được xem', of: 'trên', reached: 'Đã đạt', onWay: 'Đang đúng nhịp', slow: 'Dự kiến chưa đạt mục tiêu', yet: 'Chưa tới', passed: 'Đã qua hạn', soon: 'Chưa bắt đầu', ends: 'sẽ dừng ở', by: 'vào ngày', left: 'ngày nữa', last: 'ngày cuối', held: 'liên tiếp', weeks: 'tuần liên tiếp', months: 'tháng liên tiếp', yours: 'Phần bạn được xem', average: 'trung bình' },
)
/** How it stands, in one short line. */
export function willSays(goal: Goal, is: Standing, t: ReturnType<typeof useN>): string {
  if (goal.won || is.will === 'won') return t.reached
  if (is.will === 'over') return t.passed
  if (is.will === 'soon') return t.soon
  return is.will === 'yes' ? t.onWay : is.landing === null ? t.yet : t.slow
}
/** From nothing to the goal, with a mark where today should stand. */
export function Track({ is, goal }: { is: Standing; goal: Goal }) { return <div className="ws-num-track" data-will={goal.won ? 'won' : is.will}><i style={{ transform: `scaleX(${goal.won ? 1 : is.share})` }} />{is.adds && is.will !== 'won' && !goal.won && is.pace > 0 && is.pace < 1 ? <u style={{ insetInlineStart: `${is.pace * 100}%` }} /> : null}</div> }
