// origin: siso build. A paper on the page: laid out by the same code that writes the file, with its pictures at hand.
import { useEffect, useState } from 'react'
import type { Page } from './flow.ts'
import type { Drawn } from './make.ts'

export interface Shown { pages: Page[]; lost: string[]; /** Where the browser finds a picture that stands on it. */ urls: ReadonlyMap<string, string> }
/** Draws again when what it is made of changed (`stamp`). Null while it has never been drawn. */
export function useShown(stamp: string, make: () => Promise<Drawn[]>): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null)
  useEffect(() => {
    let off = false; const urls = new Map<string, string>()
    void Promise.all([make(), import('./here.ts').then(({ lettersHere }) => lettersHere())]).then(([all]) => {
      if (off) return
      for (const { pictures } of all) for (const [url, one] of pictures) if (!urls.has(url)) urls.set(url, URL.createObjectURL(new Blob([one.bytes as Uint8Array<ArrayBuffer>], { type: one.type })))
      setShown({ pages: all.flatMap((one) => one.laid.pages), lost: [...new Set(all.flatMap((one) => one.laid.lost))], urls })
    })
    return () => { off = true; setTimeout(() => { for (const url of urls.values()) URL.revokeObjectURL(url) }, 2_000) }
  }, [stamp])
  return shown
}

/** The letters of the paper, for whoever draws it without a picture on it. */
export function useLetters() { useEffect(() => { void import('./here.ts').then(({ lettersHere }) => lettersHere()) }, []) }
