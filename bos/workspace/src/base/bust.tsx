// origin: kit portraits. The record view uses a larger version of the same face as its list.
import { Face, hueOf } from '@siso-blocks/bos'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useAll } from './box.ts'
import { firmLetters, firmsIn, FORMED } from './firms.ts'

export function Bust({ size = 40, ...props }: { name: string; src?: string; size?: number; className?: string }) {
  return <Face {...props} size={size} />
}

// Contacts can also be firms: `firms.ts` says which.
const Firms = createContext<ReadonlySet<string>>(new Set())
export function ContactMarks({ children }: { children: ReactNode }) {
  const rows = useAll('row'), bills = useAll('bill'), repeats = useAll('repeat')
  const firms = useMemo(() => firmsIn(rows, bills, repeats), [rows, bills, repeats])
  return <Firms value={firms}>{children}</Firms>
}

/** A person is round and has a face; a firm is a rounded square with its letters, on a colour that stays its own. */
export function ContactFace({ name, src, size = 40 }: { name: string; src?: string; size?: number }) {
  const firms = useContext(Firms)
  if (src || !(firms.has(name) || FORMED.test(name.normalize('NFC')))) return <Face name={name} src={src} size={size} />
  return <span className="bos-face" aria-hidden="true" data-firm="" style={{ inlineSize: size, blockSize: size, borderRadius: Math.round(size * .26), fontSize: Math.round(size * .4), ['--face-h' as string]: hueOf(name) }}>{firmLetters(name)}</span>
}
