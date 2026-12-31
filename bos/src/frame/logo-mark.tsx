// uihub: siso:bos-logo-mark
// A business's logo, wherever it has to stand. By night it wears its night colours; one drawn in a single colour is drawn in the
// words' colour where its own would not read; and one that can do neither gets a small plate. Its rules stand in looks.css, so a page
// a server writes (`logoTag`) wears them too.
import type { CSSProperties } from 'react'
import { usePageMode } from '../hooks/page.ts'
import { logoDrawn, seenOn, type Logo, type LogoOn } from './logo.ts'
import type { Frame } from './looks.ts'

/** The ground of the frame round the page, for a logo in it. Pale is the page's own. In the business's own colour a logo that can be seen on it keeps its colours. */
export const onFrame = (frame: Frame | undefined, page?: LogoOn, logo?: Logo, look?: string): LogoOn | undefined => (frame === 'colour' ? (logo && seenOn(logo, look)) ?? 'colour' : frame === 'pale' || frame === 'side' ? page : 'night')
export function LogoMark({ of, name, size = 28, on, className }: { of: Logo; name: string; size?: number; /** Left out: the page's own, by day and by night. */ on?: LogoOn; className?: string }) {
  const page = usePageMode() === 'dark' ? 'night' : 'day', { url, one, plate, full, style } = logoDrawn(of, size, on ?? page), cls = ['bos-logo', className].filter(Boolean).join(' ')
  if (one) return <span className={cls} role="img" aria-label={name} data-one="" style={style as CSSProperties} />
  return <img className={cls} src={url} alt={name} data-plate={plate || undefined} data-full={full || undefined} style={style as CSSProperties} draggable={false} />
}
