// origin: siso build. What somebody signed and would go with them, asked of the server as the question opens: it checks the current links and versions.
import { useEffect, useState } from 'react'
import type { Mention } from '../base/model.ts'
import { gatheredToldAbout } from '../base/gather-said.ts'
import type { LinkBox } from '../base/kind.ts'
import { hrefOf, type On } from '../base/href.ts'
import { to } from '../base/words.ts'
import { useBox, type Box } from '../base/box.ts'
import { keptBy, type Kept } from '../print/kept.ts'

export interface Goes { mentions?: Mention[]; maybe?: number; hiddenMentions?: number; retention?: string; list?: string[]; hidden?: number; historyOnly?: number; papers: Kept[]; /** Those on pages whoever asks may not see. */ more: number; /** Whom it is about, said again with the yes. */ is: string }
/** Undefined until it is known: without that nobody is asked for their yes. */
export function useGoes(of: 'row' | 'thread', id: string, open: boolean, onNo: (error: unknown) => void, /** Another number: it is asked once more. */ again = 0): Goes | undefined {
  const box = useBox(), [goes, setGoes] = useState<Goes>()
  useEffect(() => {
    if (!open) { setGoes(undefined); return }
    let off = false
    setGoes(undefined)
    void box.source.foresee!(of, id).then(({ papers, more, ...rest }) => { const seen = keptBy(box, papers); if (!off) setGoes({ papers: seen, more: more + papers.length - seen.length, ...rest }) }, (error: unknown) => { if (!off) onNo(error) })
    return () => { off = true }
  }, [box, of, id, open, again])
  return goes
}

export function openItem(box: Box, { kind, id }: Mention) {
  const item = box.one(kind, id)
  if (kind === 'message') return hrefOf(box, { of: 'room', id: box.one(kind, id)?.room ?? '', at: id })
  if (kind === 'turn') return to('inbox', box.one(kind, id)?.thread)
  if (kind === 'remark') return hrefOf(box, box.one(kind, id)?.on)
  const told = item && gatheredToldAbout(kind, item, id, true, box as unknown as LinkBox)
  return told?.href ?? hrefOf(box, { of: kind, id } as On)
}
