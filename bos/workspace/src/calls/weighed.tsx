// origin: siso build. A line with *what counts in it* set in stars, drawn.
import type { ReactNode } from 'react'

export const weighed = (text: string): ReactNode => text.split('*').map((part, n) => (n % 2 ? <strong key={n}>{part}</strong> : part))
