// origin: siso build. <Tips /> once at the root of an app; <Tip> round one control. The tip itself is drawn by ./tips.ts.
import { cloneElement, useEffect, type ReactElement } from 'react'
import { watchTips } from './tips.ts'
import './tip.css'

/** Once, at the root: from then on every `title=` and every <Tip> of the page is drawn by the kit. */
export function Tips() { useEffect(watchTips, []); return null }

export interface TipProps {
  /** Few words: what it does, or the whole of what is cut short. */
  text: string
  /** The keys that do the same: "Mod+K" is ⌘ K on a Mac and Ctrl K elsewhere. */
  keys?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  /** One control that takes attributes. With no words of its own it is also called this for a screen reader. */
  children: ReactElement<Record<string, unknown>>
}
export function Tip({ text, keys, side, children }: TipProps) {
  const { children: inside, title: _title, ...is } = children.props, words = typeof inside === 'string' || is['aria-label'] || is['aria-labelledby']
  return cloneElement(children, { title: undefined, 'data-tip': text, 'data-tip-keys': keys, 'data-tip-side': side, ...(words ? {} : { 'aria-label': text }) })
}
