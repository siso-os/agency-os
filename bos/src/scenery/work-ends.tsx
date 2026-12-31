// origin: own build. WorkEnds from @siso-blocks/bos/cards. Only a complete list can be clear.
import type { ReactNode } from 'react'
import type { CardPicture } from './cards.ts'
import { PaperScene } from './paper-scene.tsx'
import './work-ends.css'

/** Each place has its own picture, so that a day's ends do not all look the same. */
export const scenes = {
  inbox: 'win-saved', needs: 'owl-closes-ledger', orders: 'fox-closes-till', calendar: 'month',
  approvals: 'owl-seals-folder', calls: 'closed', delivery: 'win-fast', purchases: 'mouse-shelves-box', drive: 'squirrel-files-tab',
  coaching: 'birds-name-cards', quests: 'win-goal', replies: 'fox-calling-cards', copy: 'win-beyond', pages: 'win-idea',
  search: 'win-idea', bell: 'owl-hangs-watch', chat: 'win-calm', day: 'win-beautiful',
} as const satisfies Record<string, CardPicture>

export type WorkEndsProps = {
  place: keyof typeof scenes
  small?: boolean
  pictures?: boolean
} & (
  | { state: 'done' | 'new' | 'miss'; complete: boolean; line: string; action: ReactNode }
  | { state: 'error'; lang: 'en' | 'vi'; retry: () => void }
)

/** Supply translated text and one next action. For an incomplete list keep the host's loading or partial-data UI. */
export function WorkEnds(props: WorkEndsProps) {
  if (props.state !== 'error' && !props.complete) return null
  const error = props.state === 'error', vi = error && props.lang === 'vi'
  return <div className="lv-end" data-place={props.place} data-state={props.state} data-small={props.small || undefined}>
    {props.state === 'done' && props.pictures !== false && <PaperScene name={scenes[props.place]} small={props.small} />}
    <div className="lv-end-copy">
      <div role={error ? 'alert' : 'status'}>{error ? vi ? 'Không tải được dữ liệu' : 'Could not load' : props.line}</div>
      {error ? <button type="button" onClick={props.retry}>{vi ? 'Thử lại' : 'Try again'}</button> : props.action}
    </div>
  </div>
}
