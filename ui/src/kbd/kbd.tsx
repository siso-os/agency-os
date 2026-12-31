// uihub: siso:kit-base-ui (Kbd: a siso build after Arc's command-palette shortcut key)
// A key or a chord, drawn the same everywhere: in a button ("Lưu  ⌘ S"), in a tooltip, in the keyboard help. KeyHint
// pairs keys with what they do. On a phone (no keyboard) hints hide themselves.
import type { ReactNode } from 'react'
import './kbd.css'

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={['kit-kbd', className].filter(Boolean).join(' ')}>{children}</kbd>
}

/** keys: ['⌘', 'K'] or ['/'] ; label: what it does. */
export function KeyHint({ keys, label, className }: { keys: string[]; label?: ReactNode; className?: string }) {
  return (
    <span className={['kit-keyhint', className].filter(Boolean).join(' ')}>
      <span className="kit-keyhint-keys">{keys.map((key) => <Kbd key={key}>{key}</Kbd>)}</span>
      {label ? <span className="kit-keyhint-label">{label}</span> : null}
    </span>
  )
}
