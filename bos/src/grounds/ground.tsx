// origin: siso build
// Renders any living, drawn, or cover ground filling its positioned parent box in the look's colours.
import { useRef, type ReactElement } from 'react'
import { CoverGroundArt } from './covers.tsx'
import { DrawnGroundArt } from './drawn.tsx'
import { GROUNDS } from './meta.ts'
import type { CoverGroundName, DrawnGroundName, GroundProps, LivingGroundName } from './types.ts'
import { useCalderaGround } from './use-caldera.ts'
import { useShaderGround } from './use-shader.ts'
import './grounds.css'

function CalderaGround({ still, quiet }: { still: boolean; quiet: boolean }): ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const ready = useCalderaGround(ref, still, quiet)
  return (
    <>
      <div className="gr-fallback" data-fallback="caldera" aria-hidden="true" />
      <canvas ref={ref} className="gr-canvas" data-ready={ready || undefined} aria-hidden="true" />
    </>
  )
}

function LivingGround({ name, still, quiet }: { name: Exclude<LivingGroundName, 'caldera'>; still: boolean; quiet: boolean }): ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const ready = useShaderGround(ref, name, still, quiet)
  return (
    <>
      <div className="gr-fallback" data-fallback={name} aria-hidden="true" />
      <canvas ref={ref} className="gr-canvas" data-ready={ready || undefined} aria-hidden="true" />
    </>
  )
}

export function Ground({ name, still = false, flat = false, quiet = false, className, style }: GroundProps): ReactElement {
  const meta = GROUNDS[name]
  const classes = ['gr', className].filter(Boolean).join(' ')
  return (
    <div
      className={classes}
      style={style}
      data-ground={name}
      data-kind={meta.kind}
      data-text={meta.text}
      data-quiet={quiet || undefined}
      data-still={still || undefined}
      aria-hidden="true"
    >
      {flat && meta.kind === 'living' ? (
        <div className="gr-fallback" data-fallback={name} aria-hidden="true" />
      ) : name === 'caldera' ? (
        <CalderaGround still={still} quiet={quiet} />
      ) : meta.kind === 'living' ? (
        <LivingGround name={name as Exclude<LivingGroundName, 'caldera'>} still={still} quiet={quiet} />
      ) : meta.kind === 'drawn' ? (
        <DrawnGroundArt name={name as DrawnGroundName} />
      ) : (
        <CoverGroundArt name={name as CoverGroundName} />
      )}
    </div>
  )
}
