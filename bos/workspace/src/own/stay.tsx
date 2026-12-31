// origin: siso build. Where the app that runs behind stands (running.ts). It lies beside the page of the open place and not in it, so that it goes
// on while somebody looks something up elsewhere: what they were typing there is still there when they come back.
import { useRef, useState } from 'react'
import { Button, SkeletonText, StateNotice } from '@siso-blocks/bos/ui'
import { useMe } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { useAs } from '../roles/as.ts'
import type { Block } from './block.ts'
import { useHold } from './use-hold.ts'
import { thereOf } from './where.ts'
import './stay.css'

const useT = words(
  { away: '{it} does not answer just now', awayLine: 'It runs beside this workspace, and what is kept there is safe. The rest of the workspace goes on.', shut: '{it} is not open to you', shutLine: 'An owner can open it in the settings.', again: 'Try again', as: 'Not to be seen through other eyes', asLine: '{it} runs beside this workspace and knows only you. Go back to yourself to open it.' },
  { away: '{it} đang không trả lời', awayLine: 'Ứng dụng này chạy bên cạnh, dữ liệu trong đó vẫn an toàn. Các phần khác vẫn dùng được.', shut: 'Bạn chưa được mở {it}', shutLine: 'Chủ có thể mở mục này trong cài đặt.', again: 'Thử lại', as: 'Không xem được bằng mắt người khác', asLine: '{it} chạy bên cạnh và chỉ biết bạn. Hãy trở về là chính bạn để mở.' },
)
/** `here`: the place that is open, when that app draws it. */
export default function Stay({ modules, here, onTitle }: { modules: Module[]; here?: Block; onTitle: (name: string) => void }) {
  // Which of its places was open last: it lies there as that one left it.
  const [first, setFirst] = useState<string | null>(null), [last, setLast] = useState(here?.id), all = modules as Block[], app = here ?? all.find((one) => one.id === last && one.runs) ?? all.find((one) => one.runs), as = useAs(), t = useT(), it = app?.label ?? ''
  if (here && first === null && !as) setFirst(thereOf(location.hash, modules)); if (here && here.id !== last) setLast(here.id)
  if (as) return here ? <div className="ws-stay" data-shown=""><NotHere bare title={t.as} line={t.asLine.replace('{it}', it)} why="locked" /></div> : null
  return first === null || !app ? null : <Frame app={whole(all, app)} away={app.away} first={first} shown={!!here} modules={modules} onTitle={onTitle} t={t} />
}
/** The block of the whole app, whichever of its screens is open: one frame for all of them. */
const whole = (modules: Block[], app: Block) => modules.find((one) => one.runs && [one.behind].flat().includes('/*')) ?? app
function Frame({ app: { id, label }, away, first, shown, modules, onTitle, t }: { app: Block; away?: string; first: string; shown: boolean; modules: Module[]; onTitle: (name: string) => void; t: ReturnType<typeof useT> }) {
  const frame = useRef<HTMLIFrameElement>(null), { stands, why, again } = useHold(frame, { id, person: useMe().id, away, places: modules, onTitle })
  return (
    <div className="ws-stay" data-shown={shown || undefined} inert={!shown}>
      <iframe ref={frame} src={first} title={label} data-stands={stands || undefined} referrerPolicy="same-origin" allow="clipboard-read; clipboard-write; camera; microphone; geolocation; fullscreen; autoplay; display-capture; web-share" allowFullScreen />
      {why ? (why === 'shut' ? <NotHere bare title={t.shut.replace('{it}', label)} line={t.shutLine} why="locked" onBack={again} backLabel={t.again} /> : <StateNotice kind="offline" title={t.away.replace('{it}', label)} why={t.awayLine} action={<Button onClick={again}>{t.again}</Button>} />) : stands ? null : <div className="ws-stay-wait"><SkeletonText lines={2} /><SkeletonText lines={7} /></div>}
    </div>
  )
}
