// origin: kit portraits. The record view uses a larger version of the same face as its list.
import { Face, hueOf } from '@siso-blocks/bos'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useAll } from './box.ts'

export function Bust({ size = 40, ...props }: { name: string; src?: string; size?: number; className?: string }) {
  return <Face {...props} size={size} />
}

// Contacts can also be firms. Use the recorded kind, or the legal form a firm writes in its own name, never a guess based on someone's surname.
const Firms = createContext<ReadonlySet<string>>(new Set())
const trades = new Set(['business', 'company', 'firm', 'hotel', 'interiors', 'lets', 'supplier'])
export function ContactMarks({ children }: { children: ReactNode }) {
  const rows = useAll('row')
  const firms = useMemo(() => {
    const names = new Set<string>()
    for (const row of rows) {
      const { name, kind } = row.values
      if (!row.bin && typeof name === 'string' && (row.table === 'suppliers' || (typeof kind === 'string' && trades.has(kind)))) names.add(name)
    }
    return names
  }, [rows])
  return <Firms value={firms}>{children}</Firms>
}

/** "Công ty TNHH Nắng Mai", "Quince Homes Ltd": only a firm writes its name so. */
const FORMED = /^công ty\s|\s(?:ltd|limited|llc|inc|plc|gmbh|sarl|jsc)\.?$/i
/** What every firm's name has in it says nothing about this one. */
const COMMON = /^(the|and|of|a|cty|cp|tnhh|mtv|ltd|limited|llc|inc|co|plc|gmbh|bv|sarl)$/i
/** "Quince Homes" is QH, "The Old Mill" OM, "Công ty TNHH Nắng Mai" NM, "Kindling" K. */
export function firmLetters(name: string): string {
  const words = name.normalize('NFC').replace(/^công ty\s+/i, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean), own = words.filter((one) => !COMMON.test(one))
  return (own.length ? own : words).slice(0, 2).map((one) => [...one][0]!.toLocaleUpperCase()).join('')
}

/** A person is round and has a face; a firm is a rounded square with its letters, on a colour that stays its own. */
export function ContactFace({ name, src, size = 40 }: { name: string; src?: string; size?: number }) {
  const firms = useContext(Firms)
  if (src || !(firms.has(name) || FORMED.test(name.normalize('NFC')))) return <Face name={name} src={src} size={size} />
  return <span className="bos-face" aria-hidden="true" data-firm="" style={{ inlineSize: size, blockSize: size, borderRadius: Math.round(size * .26), fontSize: Math.round(size * .4), ['--face-h' as string]: hueOf(name) }}>{firmLetters(name)}</span>
}
