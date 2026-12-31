// The game's half of the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const css = 'bos/src/game/game.css', from = {
  origin: 'siso build on bos/src/game/engine.ts; the shapes of Trophy UI (MIT, github.com/trophyso/ui), drawn again',
}
const entry = (id: string, name: string, summary: string, use_when: string[], avoid_when: string[]): BankEntry => ({ id, name, job: 'game', summary, use_when, avoid_when, ...from, files: [`bos/src/game/${id}.tsx`, css] })

export const GAME_ENTRIES: BankEntry[] = [
  entry('wins-strip', 'WinsStrip', 'The game in one row on the morning page: level, the week, the nearest quest, the next reward. Links to the rest.', ['The first page of any Agency OS, under the greeting.'], ['A page about the game itself: the cards below.']),
  entry('level-card', 'LevelCard', 'One person\'s level as an emblem, the way to the next as a bar, today\'s and this week\'s points.', ['The top of a person\'s own page or of their wins.'], ['Comparing people: RankBoard.']),
  entry('rhythm-card', 'RhythmCard', 'The week as seven columns and the weeks before as marks. Days off do not count against anyone; a quiet week spends one held in hand.', ['Showing a steady habit without punishing a break.'], ['Hours worked or attendance: that is not a game.']),
  entry('quest-list', 'QuestList', 'A few things worth finishing today, this week, this month: how far each is and what it gives.', ['Three to five aims that match the work that matters.'], ['A task list: tasks are records, not quests.']),
  entry('rank-board', 'RankBoard', 'A podium and bars for a stretch of days, with your own row always in view and the points to climb one place. Can hide every name but yours.', ['A team that chose to have a board.', 'Sales, support, content: work that can be counted fairly.'], ['Pay or commission: never on a board.', 'Fewer than four people: use GoalRace together.']),
  entry('badge-wall', 'BadgeWall', 'Every badge, earned in colour and the rest in outline with the way so far, the nearest one first.', ['A person\'s own page, a profile.'], ['One badge just earned: Celebrate.']),
  entry('reward-ladder', 'RewardLadder', 'Rewards for time together (two weeks, a month, a year) as a path walked up to today.', ['Staff, members, clients or creators who stay.'], ['Rewards for points: BadgeWall or QuestList.']),
  entry('goal-race', 'GoalRace', 'One goal the whole team pulls at: how far, where an even pace stands today, what each day left has to bring.', ['A month\'s sales, a launch, a backlog to clear.'], ['One person\'s own target: TargetProgress.']),
  entry('wins-card', 'WinsCard', 'The strip stood up for a side column: the level, this week day by day, and the nearest quest.', ['The side column of a home page.'], ['Across the top of a page: WinsStrip.']),
  entry('kudos-list', 'KudosList', 'Thank-yous between people, each with why, and one button to say another.', ['Teams where good work is easy to overlook.'], ['Comments on a record: Timeline.']),
  entry('celebrate', 'Celebrate', 'The moment something is reached: its emblem, what it gave, a handful of paper, one button to carry on.', ['In a dialog opened by the action that earned it: a level, a first, a goal.'], ['Every small success: a toast.', 'A page somebody came to read.']),
  entry('points-book', 'PointsBook', 'Where every point came from, line by line, and why a line gave less: day limit, counted already, taken back.', ['Behind every board, so people can check it.'], ['The business\'s own audit log: Timeline.']),
]
