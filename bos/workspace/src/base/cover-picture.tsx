// origin: siso build. The picture at the head of the first page, or in a list of them.
import { LivingWorld, StillWorld } from './sky/living.tsx'
import { worldOf } from './sky/worlds.ts'
import { Toned } from './toned.tsx'

/** With no picture of its own a business has the lake. `ground`: `world:<place>` for another one. `master`: a grey picture that takes both its
 *  colours. `living`: it is the greeting, so the sky is drawn over it; anywhere else it is one still painting of the hour. */
export function Cover({ master, ground, living, className }: { master?: string; ground?: string; living?: boolean; className: string }) {
  if (master) return <Toned master={master} className={className} />
  return living ? <LivingWorld key={worldOf(ground).id} className={className} world={worldOf(ground)} /> : <StillWorld className={className} world={worldOf(ground)} />
}
