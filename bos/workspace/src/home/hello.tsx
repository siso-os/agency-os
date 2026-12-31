// origin: siso build. "Good afternoon, Nora": the title of the first page, on a computer and on a phone.
import { useRef } from 'react'
import { useFit } from './use-fit.ts'
import './hello.css'

/** `warm`: on a phone the name stands on its own line, in the light of the house. */
export function Hello({ greets, name, warm = false }: { greets: string; name: string; warm?: boolean }) {
  const title = useRef<HTMLHeadingElement>(null), Name = warm ? 'em' : 'span'
  useFit(title, warm, `${greets}, ${name}`)
  return <h1 ref={title}><span className="ws-greets"><span>{greets}{name ? ',' : ''}</span>{name ? <> <Name>{name}</Name></> : null}</span></h1>
}
