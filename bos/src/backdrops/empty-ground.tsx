// uihub: siso:bos-empty-ground
// A quiet drawn ground for an empty page or a printed cover: calm geometric line work, optional Scene mark,
// one headline, one short line, and one next action. Flattens cleanly when printed.
import type { ReactElement, ReactNode } from 'react'
import { Scene, type SceneName } from '../art/index.ts'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Backdrop } from './backdrop.tsx'
import type { BackdropTone, QuietGroundName } from './types.ts'
import './backdrops.css'

export interface EmptyGroundProps extends BosCommon {
  /** Headline shown on the quiet ground. */
  title: string
  /** One short supporting line or cover metadata (date, code, author). */
  note?: string
  /** Which quiet pattern sits behind the cover (default: contour). */
  ground?: QuietGroundName
  /** How strong the ground is (default `wash`). */
  tone?: BackdropTone
  /** Optional Scene drawing from bos/src/art. */
  scene?: SceneName
  /** Optional single primary action. */
  action?: ReactNode
  /** Taller cover layout suited for printed front pages. */
  cover?: boolean
  /** Optional footer mark (e.g. reference number or edition date). */
  stamp?: string
}

export function EmptyGround({
  title,
  note,
  ground = 'contour',
  tone = 'wash',
  scene,
  action,
  cover,
  stamp,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: EmptyGroundProps): ReactElement {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('empty.label')} height={cover ? 340 : 260}>
      {() => (
        <div className={['bos bos-empty-ground-wrap', cover && 'is-cover', className].filter(Boolean).join(' ')}>
          <Backdrop value={{ kind: 'drawn', name: ground, tone, dim: 0, moving: false }} quiet="center" preview className="bos-empty-ground">
            <div className="bos-empty-ground-inner">
              {scene ? <Scene name={scene} width={cover ? 148 : 124} className="bos-empty-ground-scene" /> : null}
              <h2 className="bos-empty-ground-title"><Trunc lines={2}>{title}</Trunc></h2>
              {note ? <p className="bos-empty-ground-note" dir="auto" title={note}>{note}</p> : null}
              {action && !readOnly ? <div className="bos-empty-ground-act">{action}</div> : null}
              {stamp ? <span className="bos-empty-ground-stamp">{stamp}</span> : null}
            </div>
          </Backdrop>
        </div>
      )}
    </BosFrame>
  )
}
