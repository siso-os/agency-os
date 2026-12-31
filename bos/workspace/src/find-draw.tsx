// origin: siso build. The pictures beside what the search opens on. What stands there, and in what order, is decided in find-open.ts.
import type { ComponentProps, ReactNode } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import { Who } from './agents/face.tsx'
import { PagePicture } from './base/art.tsx'
import { Glyph } from './base/glyph.tsx'
import type { Person } from './base/model.ts'
import { AskFace } from './yes/face.tsx'

type Drawn = ComponentProps<typeof PagePicture>
export const placeDrawn = (id: Drawn['id'], icon: Drawn['icon'], size: number): ReactNode => <PagePicture id={id} icon={icon} size={size} />
export const glyphDrawn = (icon: string): ReactNode => <Glyph icon={icon} size={20} />
export const personDrawn = (person: Person): ReactNode => <Who person={person} size={28} />
/** A colleague, with a green dot while they are here. */
export const faceDrawn = (person: Person, here: boolean): ReactNode => <span className="ws-find-who" data-here={here || undefined}><Who person={person} size={40} /></span>
export const askDrawn = (one: { id: string; href: string; by?: string }): ReactNode => <AskFace id={one.id} href={one.href} by={one.by} size={32} />
export const YES: ReactNode = <Check aria-hidden="true" />
export const OPEN: ReactNode = <ArrowRight aria-hidden="true" />
export const NO: ReactNode = <X aria-hidden="true" />
