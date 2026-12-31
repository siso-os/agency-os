// uihub: siso:bos-my-desk
import { useState } from 'react'
import { Living } from '@siso-blocks/bos/cards'
import { ClaySpot } from '../base/art.tsx'
import { isWorld, worldOf } from '../base/sky/worlds.ts'
import { lampFinish, mugAnimal, styleOf, type Piece } from './layout.ts'

const files = import.meta.glob<string>('./props/*.webp', { eager: true, import: 'default' })
const animals = ['win-calm', 'win-idea', 'win-beautiful', 'win-fast'] as const
const mugs = { fox: '', otter: '-blue', hedgehog: '-green' }
export function picture(id: Piece | 'lit', owner: string) {
  const suffix = id === 'lamp' || id === 'lit' ? lampFinish(owner) : id === 'mug' ? mugs[mugAnimal({ id: owner })] : ''
  return files['./props/' + id + suffix + '.webp']
}
export function Art({ id, owner, photo, cover, text, flipped }: { id: Piece; owner: string; photo?: string; cover?: string; text?: string; flipped?: boolean }) {
  const src = picture(id, owner), [missing, setMissing] = useState<string>()
  const image = photo || (isWorld(cover) ? worldOf(cover).links.noon : cover)
  const animal = animals[(styleOf(owner) + Number(!!flipped)) % animals.length]!
  if (id === 'note') return <span className="ds-note">{text}</span>
  if (id === 'frame') return <span className="ds-frame" style={{ backgroundImage: 'url(' + src + ')' }}>{!flipped && image && missing !== image ? <img src={image} alt="" onError={() => setMissing(image)} /> : <Living name={animal} />}</span>
  if (id === 'lamp' || id === 'mug' || id === 'pot' || id === 'books' || id === 'radio' || id === 'dormouse' || id === 'takeaway') return <img draggable={false} src={src} alt="" />
  return <ClaySpot name={id} size={76} tint="#db9047" style={{ width: '100%', height: '100%' }} />
}
