// origin: siso build. The one thing to do on a page: an icon and its word. It stands at the end of the page's first row, and on
// a phone it is a square with its icon: `data-square` says that of a row that is not a page's `Head`.
import type { ComponentProps, ReactNode } from 'react'

type Look = { icon: ReactNode; label: string; 'data-square'?: '' }
export function Do({ icon, label, className, ...rest }: Look & Omit<ComponentProps<'button'>, 'children'>) { return <button type="button" title={label} {...rest} className={['ws-do', className].filter(Boolean).join(' ')}>{icon}<span>{label}</span></button> }
export function DoLink({ icon, label, ...rest }: Look & Omit<ComponentProps<'a'>, 'children'>) { return <a title={label} {...rest} className="ws-do">{icon}<span>{label}</span></a> }
/** The same, for choosing files. */
export function DoFiles({ icon, label, onFiles, ...rest }: Look & { onFiles: (files: FileList | null) => void; multiple?: boolean; accept?: string }) { return <label className="ws-do" title={label}>{icon}<span>{label}</span><input type="file" className="sr-only" {...rest} onChange={(event) => { onFiles(event.target.files); event.target.value = '' }} /></label> }
