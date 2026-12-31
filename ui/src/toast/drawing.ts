import type { ComponentType } from 'react'
import type { ToastStackProps } from '../arc/toast-stack/toast-stack.tsx'

const fetched = () => import('../arc/toast-stack/toast-stack.tsx')
const later = () => new Promise<void>((then) => { setTimeout(then, 1_500) })

/** What draws the toasts. Where it cannot be had (the line dropped, or a new version took its place), it is asked for once more; after that the
 *  messages are lost, never the page. */
export const drawing = (get = fetched, wait = later): Promise<{ default: ComponentType<ToastStackProps> }> =>
  get().catch(() => wait().then(get)).then((all) => ({ default: all.ToastStack }), () => ({ default: () => null }))
