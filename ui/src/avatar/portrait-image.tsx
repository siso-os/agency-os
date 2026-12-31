// uihub: siso:portrait-image
import { useSyncExternalStore } from 'react'
import { facesNow, hearFaces, portraitOf, type FaceDress } from './portrait.ts'

/** What the drawn faces wear now, heard again when the business changes it. */
export const useFaces = (): FaceDress => useSyncExternalStore(hearFaces, facesNow, facesNow)
/** The drawn face of somebody without a photo. The name beside it says who they are. */
export function Portrait({ name }: { name: string }) {
  return <img data-portrait="" src={portraitOf(name, useFaces())} alt="" draggable={false} />
}
