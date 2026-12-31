// origin: siso build. An address of a shop's own: does it lead here already? The house gives a small drawing for each shop at any address that is
// not the one somebody works at (`/in/shop/<id>.svg`). This browser asks for it there, so what it says is what a customer would meet.
import { useEffect, useRef, useState } from 'react'

const PATIENCE = 8_000
const seen = (host: string, id: string) => new Promise<boolean>((done) => {
  const drawing = new Image(), late = setTimeout(() => end(false), PATIENCE), end = (is: boolean) => { clearTimeout(late); drawing.onload = drawing.onerror = null; done(is) }
  drawing.onload = () => end(true); drawing.onerror = () => end(false); drawing.src = `https://${host}/in/shop/${encodeURIComponent(id)}.svg?${Date.now()}`
})
/** `onHere` is told once it does. */
export function useAddress({ host, id, onHere }: { host: string | undefined; id: string; onHere: () => void }): { is: 'still' | 'looking' | 'not'; look: () => void } {
  const [is, say] = useState<'still' | 'looking' | 'not'>('still'), now = useRef(host), told = useRef(onHere)
  useEffect(() => { told.current = onHere })
  useEffect(() => { now.current = host; say('still') }, [host])
  const look = () => { if (!host) return; say('looking'); void seen(host, id).then((there) => { if (now.current !== host) return; say(there ? 'still' : 'not'); if (there) told.current() }) }
  return { is, look }
}
