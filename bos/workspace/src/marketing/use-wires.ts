// origin: siso build. Which of our networks this server can post to by itself.
import { useEffect, useState } from 'react'

export function useWires(): { facebook: boolean; instagram: boolean } {
  const [wires, setWires] = useState({ facebook: false, instagram: false })
  useEffect(() => {
    let alive = true
    void fetch('/api/marketing/wires', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (alive && data) setWires({ facebook: !!data.facebook, instagram: !!data.instagram }) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  return wires
}
