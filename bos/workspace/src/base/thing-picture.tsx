// The same artwork can appear on an order, product card or invoice line.
import { Picture } from './picture.tsx'
import { useThingSource } from './use-thing-source.ts'

export function ThingPicture({ src, name, first }: { src?: string | undefined; name: string; first: boolean }) {
  const image = useThingSource(src, first)
  if (!image) return <Picture name={name} small />
  return <img className="ws-thing-photo" data-tile={image.tile} data-scene={image.scene} alt={name}
    loading="lazy" decoding="async" draggable={false} crossOrigin={image.anonymous ? 'anonymous' : undefined}
    src={image.src} onError={image.fail} onLoad={event => image.loaded(event.currentTarget)} />
}
