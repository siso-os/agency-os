// origin: siso build. One page of an extension, as the server draws it: nothing while it comes, `failed` when it did not, and a way to ask again.
import { useEffect, useState } from 'react'

export function usePage(extension: string, id: string): [said: { html: string } | 'failed' | null, again: () => void] {
  const [said, setSaid] = useState<{ html: string } | 'failed' | null>(null), [turn, setTurn] = useState(0)
  useEffect(() => {
    const stop = new AbortController(); setSaid(null)
    fetch(`/api/ext/${extension}/pages/${id}`, { signal: stop.signal, headers: { accept: 'application/json' } })
      .then(async (answer) => { if (!answer.ok) throw new Error(String(answer.status)); const { html } = await answer.json() as { html: string }; setSaid({ html }) })
      .catch(() => { if (!stop.signal.aborted) setSaid('failed') })
    return () => stop.abort()
  }, [extension, id, turn])
  return [said, () => setTurn((one) => one + 1)]
}
