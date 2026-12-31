// origin: siso build. Who makes a thing, as people know them: the maker's own logo where the house keeps one (`House.makes`), else the name.
import type { ReactNode } from 'react'
import { useHouse } from './box.ts'
import './make.css'

/** Under which name a logo is kept: "SMEG", "Smeg" and " smeg" are one maker. */
export const makeKey = (name: string) => name.trim().toLocaleLowerCase('en')
/** A wide name stands lower than a round sign, so that both weigh the same in a line of words. */
export const makeSize = (wide: number) => { const high = Math.min(17, Math.max(8, Math.sqrt(620 / Math.max(.4, wide)))); return { height: Math.round(high), width: Math.round(high * wide) } }

/** `after`: what stands behind it in the same line, with a point between the two. */
export function Make({ name, after }: { name?: string | null; after?: ReactNode }) {
  const { makes } = useHouse(), mark = name ? makes?.[makeKey(name)] : undefined
  return <>{mark ? <img className="ws-maker" src={mark.url} {...makeSize(mark.wide)} alt={name!} title={name!} loading="lazy" draggable={false} /> : name}{name && after ? ' · ' : null}{after}</>
}
