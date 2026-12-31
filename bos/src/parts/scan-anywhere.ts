// origin: kit build; the timing rule of onscan.js (MIT, github.com/axenox/onscan.js), written again for this kit
// A hand scanner works wherever the cursor is. It is a keyboard that types a code faster than any hand and ends with
// Enter, so a run of quick keys is a code, whatever has the focus:
//   - what it typed into a note or an amount is taken out again, and its Enter presses nothing;
//   - a field that wants codes (role="combobox", or data-scan) keeps it and works as before, with the code put right.
// The physical key is read, not the letter: a Vietnamese typing tool turns "aa", "dd" and "ow" inside a code into â, đ, ơ.
import { useEffect, useRef } from 'react'

export interface ScanAnywhereOptions {
  /** Off while something else owns the scanner (a camera panel). */
  enabled?: boolean
  /** Shorter than this is a hand. */
  minLength?: number
  /** Average milliseconds between keys; a quick typist needs about 80. */
  maxGap?: number
}

const SHIFTED: Record<string, string> = { Minus: '_', Period: '>', Slash: '?', Equal: '+' }
const PLAIN: Record<string, string> = { Minus: '-', Period: '.', Slash: '/', Equal: '=', NumpadSubtract: '-', NumpadDecimal: '.', NumpadDivide: '/', NumpadAdd: '+' }

/** The character a key stands for on a scanner (which types as a US keyboard); null for a key no code holds. */
export function scannedKey(code: string, shift: boolean): string | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)
  if (digit?.[1]) return digit[1]
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter?.[1]) return shift ? letter[1] : letter[1].toLowerCase()
  return (shift ? SHIFTED[code] : undefined) ?? PLAIN[code] ?? null
}

type Field = HTMLInputElement | HTMLTextAreaElement
const fieldOf = (el: Element | null): Field | null => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null)
const wants = (el: Element | null) => !!el?.closest('[role="combobox"], [data-scan]')
/** Puts a value in a field the way typing does, so the screen's own state follows. */
function write(field: Field, value: string) {
  const own = Object.getOwnPropertyDescriptor(field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')
  own?.set?.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

export function useScanAnywhere(onCode: (code: string) => void, { enabled = true, minLength = 6, maxGap = 35 }: ScanAnywhereOptions = {}) {
  const heard = useRef(onCode)
  heard.current = onCode
  useEffect(() => {
    if (!enabled) return
    let code = '', first = 0, last = 0, field: Field | null = null, was = ''
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Shift') return
      const now = e.timeStamp
      if (now - last > maxGap * 4) code = '' // a pause: whatever came before was a hand
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Tab') {
        const got = code
        code = ''
        if (got.length < minLength || (now - first) / got.length > maxGap) return
        if (wants(document.activeElement)) {
          // Its own field: only put right what a typing tool changed; its Enter goes on to the field.
          if (field && field.value !== was + got) write(field, was + got)
          return
        }
        e.preventDefault(); e.stopPropagation()
        if (field?.isConnected && field.value !== was) write(field, was)
        heard.current(got)
        return
      }
      const ch = scannedKey(e.code, e.shiftKey)
      if (ch === null) { code = ''; return }
      if (!code) { first = now; field = fieldOf(document.activeElement); was = field?.value ?? '' }
      code += ch
      last = now
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [enabled, minLength, maxGap])
}
