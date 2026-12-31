// origin: siso build. The parts picked by hand over others that do the same job, so an agent takes these first. Plain data: node reads it.
// bos/test/picks.test.ts keeps both lists the same as the table of picks.
export const CHOSEN: readonly string[] = [
  'account-menu', 'agent-plan', 'aim-list', 'arrival', 'assistant-answer', 'assistant-state', 'backdrop', 'badge-wall', 'balance-card', 'bars-plot',
  'bento-card', 'calendar-board', 'calendar-heat', 'colour-picker', 'command-search', 'compare-plot', 'composer', 'countdown', 'day-switch',
  'doc-timeline', 'dock', 'edit-profile', 'figure-card', 'first-steps', 'flow-plot', 'folder-card', 'form-steps', 'funnel-flow', 'hour-heatmap',
  'hundred-plot', 'invite-welcome', 'kpi-spark', 'level-card', 'list-card', 'member-card', 'mix-plot', 'nest-plot', 'new-version', 'news-card',
  'notch-frame', 'notifications', 'orb', 'points-book', 'profile-page', 'rank-board', 'ranking-bars', 'repeat-picker', 'reward-ladder',
  'rhythm-card', 'scrub-plot', 'share-plot', 'sign-in', 'slope-plot', 'sort-list', 'spread-plot', 'standing-card', 'start-card', 'stories',
  'target-dial', 'tool-call', 'tree-view', 'trend-plot', 'version-diff', 'week-bars', 'work-list', 'work-queue', 'year-plot',
]
/** What a chart has to say, and the one chosen to say it. */
export const CHART_FOR: readonly (readonly [says: string, id: string])[] = [
  ['earnings over time', 'trend-plot'],
  ['each day, one bar each', 'bars-plot'],
  ['where it came from', 'share-plot'],
  ['a goal', 'target-dial'],
  ['pace against another month', 'compare-plot'],
  ['headline tile', 'kpi-spark'],
  ['days of the year', 'year-plot'],
  ['days and pace together', 'mix-plot'],
  ['two measures, place by place', 'mix-plot'],
  ['leaderboard', 'ranking-bars'],
  ['money flow', 'flow-plot'],
  ['two of the same, side by side', 'compare-plot'],
  ['weekday by hour', 'hour-heatmap'],
  ['how healthy something is', 'target-dial'],
  ['money tiles', 'kpi-spark'],
  ['funnel', 'funnel-flow'],
  ['the usual, the best and the worst', 'spread-plot'],
  ['parts of a whole, by size', 'nest-plot'],
  ['before and after', 'slope-plot'],
  ['share as a hundred squares', 'hundred-plot'],
]
