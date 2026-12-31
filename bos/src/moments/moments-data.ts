// origin: siso build
// Metadata and motion rules for business moments, waiting states and calm pulses. Pure data, no React.

export const MOTION_RULES = [
  'Subject first, proof second, sparkle last: the object lands in 0-45%, the telling action fires in 35-80%, at most two follow-through details settle in 65-100%.',
  'One earned overshoot, never mushy: physical objects overshoot once by 3-10% on landing; drawn lines decelerate cleanly with zero wobble.',
  'Earn the stillness and stop cleanly: every moment finishes in 0.6-1.8 s into a balanced still frame, waiting states delay 250 ms, loops pause off-screen or in hidden tabs, and reduced motion jumps to the finished state.',
] as const

export type MomentTone = 'action' | 'ok' | 'warn' | 'crit' | 'gold'

export interface MomentSpec {
  readonly duration: number
  readonly tone: MomentTone
  readonly label: string
  readonly group: 'money' | 'work' | 'people' | 'ops' | 'growth'
}

export const MOMENT_SPECS = {
  paid: { duration: 1000, tone: 'ok', label: 'Paid', group: 'money' },
  'money-arrives': { duration: 1200, tone: 'gold', label: 'Money arrives', group: 'money' },
  sent: { duration: 950, tone: 'action', label: 'Sent', group: 'work' },
  delivered: { duration: 1150, tone: 'ok', label: 'Delivered', group: 'ops' },
  'order-in': { duration: 1050, tone: 'action', label: 'Order in', group: 'money' },
  signed: { duration: 1500, tone: 'action', label: 'Signed', group: 'work' },
  approved: { duration: 950, tone: 'ok', label: 'Approved', group: 'work' },
  'sent-back': { duration: 1050, tone: 'warn', label: 'Sent back', group: 'work' },
  'goal-reached': { duration: 1500, tone: 'gold', label: 'Goal reached', group: 'growth' },
  'new-customer': { duration: 1100, tone: 'action', label: 'New customer', group: 'people' },
  'five-stars': { duration: 1350, tone: 'gold', label: 'Five stars', group: 'people' },
  booked: { duration: 1050, tone: 'action', label: 'Booked', group: 'people' },
  'checked-in': { duration: 1000, tone: 'ok', label: 'Checked in', group: 'people' },
  'on-air': { duration: 1150, tone: 'crit', label: 'On air', group: 'ops' },
  'off-air': { duration: 900, tone: 'action', label: 'Off air', group: 'ops' },
  'shift-handed-over': { duration: 1250, tone: 'action', label: 'Shift handed over', group: 'ops' },
  'stock-counted': { duration: 1200, tone: 'ok', label: 'Stock counted', group: 'ops' },
  'file-stored': { duration: 1100, tone: 'action', label: 'File stored', group: 'work' },
  printed: { duration: 1300, tone: 'action', label: 'Printed', group: 'ops' },
  'backed-up': { duration: 1250, tone: 'ok', label: 'Backed up', group: 'ops' },
  'streak-kept': { duration: 1350, tone: 'gold', label: 'Streak kept', group: 'growth' },
  'level-up': { duration: 1550, tone: 'gold', label: 'Level up', group: 'growth' },
} as const satisfies Record<string, MomentSpec>

export type MomentName = keyof typeof MOMENT_SPECS
export const MOMENTS = Object.keys(MOMENT_SPECS) as MomentName[]

export interface WaitingSpec {
  readonly label: string
  readonly defaultSize: number
}

export const WAITING_SPECS = {
  page: { label: 'Loading page', defaultSize: 72 },
  list: { label: 'Loading list', defaultSize: 72 },
  search: { label: 'Searching', defaultSize: 64 },
  thinking: { label: 'Thinking', defaultSize: 64 },
  writing: { label: 'Writing', defaultSize: 64 },
  sending: { label: 'Sending', defaultSize: 64 },
  uploading: { label: 'Uploading', defaultSize: 64 },
  recording: { label: 'Recording', defaultSize: 64 },
  connecting: { label: 'Connecting', defaultSize: 64 },
  'counting-money': { label: 'Counting money', defaultSize: 64 },
} as const satisfies Record<string, WaitingSpec>

export type WaitingName = keyof typeof WAITING_SPECS
export const WAITINGS = Object.keys(WAITING_SPECS) as WaitingName[]

export type PulseTone = 'live' | 'late' | 'new'
