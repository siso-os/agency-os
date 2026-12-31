// origin: siso build. The card somebody was sent to comes into view.
import { useEffect } from 'react'
export function useToCard(id: string | undefined): void {
  useEffect(() => { if (id) document.getElementById(`thx-${id}`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [id])
}
