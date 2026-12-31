// origin: siso build. The password of one login on the page: looked at for a moment or copied without being shown, with the second look before it.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import { Unsure } from '../base/model.ts'

/** So long it stands there to be read. */
const SHOWN = 30_000, SAID = 1_800
/** Straight onto the clipboard. The browser gets the promise of it, so the press still counts when the answer comes. */
async function copied(get: () => Promise<string>) {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) { await navigator.clipboard.writeText(await get()); return }
  const got = get(), put = navigator.clipboard.write([new ClipboardItem({ 'text/plain': got.then((word) => new Blob([word], { type: 'text/plain' })) })])
  put.catch(() => {})
  await got; await put
}
export interface Word { /** What it is, while it is shown. */ word: string; did: boolean; wrong: string; busy: boolean; /** They have to show first that it is them: with their password, or they have none yet. */ asks: 'prove' | 'none' | ''; take: (how: 'saw' | 'copied') => void; /** They have shown it: on with what they wanted. */ on: () => void; hide: () => void }
export function useWord(id: string): Word {
  const { source } = useBox(), [word, setWord] = useState(''), [did, setDid] = useState(0), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false), [wants, setWants] = useState<{ how: 'saw' | 'copied'; none: boolean } | null>(null)
  useEffect(() => { if (!word) return; const ends = setTimeout(() => setWord(''), SHOWN); return () => clearTimeout(ends) }, [word])
  useEffect(() => { if (!did) return; const ends = setTimeout(() => setDid(0), SAID); return () => clearTimeout(ends) }, [did])
  const take = (how: 'saw' | 'copied') => {
    if (!source.logins) return
    setBusy(true); setWrong('')
    const get = () => source.logins!.look(id, how)
    void (how === 'saw' ? get().then(setWord) : copied(get).then(() => setDid((n) => n + 1))).then(() => setWants(null), (error: Error) => { if (error instanceof Unsure) setWants({ how, none: error.none }); else { setWants(null); setWrong(error.message) } }).finally(() => setBusy(false))
  }
  return { word, did: did > 0, wrong, busy, asks: !wants ? '' : wants.none ? 'none' : 'prove', take, on: () => { if (wants) take(wants.how) }, hide: () => { setWord(''); setWants(null); setWrong('') } }
}
