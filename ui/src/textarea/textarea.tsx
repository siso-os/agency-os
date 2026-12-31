// uihub: siso:kit-base-ui (shadcn:textarea,)
// shadcn/ui textarea primitive (MIT, https://ui.shadcn.com). Registry dependency
// of prompt-kit's prompt-input; same shape as the operator's base-nova set.
// forwardRef from React 18 days (still valid on 19). Moved from apps/streaming/src/ui in unit K2.
// Ours, not shadcn's: the box grows with what is typed (field-sizing: content) but never shrinks under the height its
// empty state drew. An empty box is as tall as its placeholder, and a long placeholder wraps to two or three lines on a
// phone: the first key typed dropped it to one line and pulled the form up under the finger (22 px on the
// ask box at 390 px). The empty height is held as its min-height, measured again when the box is empty and resized.
import * as React from "react"

import { cn } from "../cn.ts"
import "../field/cut.css"
import { useRoom } from "../input/room.tsx"
import { useHoldEmptyHeight } from "./use-hold-empty-height.ts"

const Box = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function Textarea(
  { className, ...props },
  ref
) {
  const own = React.useRef<HTMLTextAreaElement | null>(null)
  useHoldEmptyHeight(own)
  const setRef = React.useCallback((node: HTMLTextAreaElement | null) => {
    own.current = node
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }, [ref])
  return (
    <textarea
      ref={setRef}
      data-slot="textarea"
      className={cn(
        "kit-cut flex field-sizing-content min-h-16 w-full rounded-[var(--sys-radius-control)] border border-[var(--sys-line-strong)] bg-[var(--sys-field)] px-2.5 py-2 text-sm placeholder:text-muted-foreground hover:not-disabled:not-aria-invalid:not-focus-visible:border-[var(--sys-ink-muted)] focus-visible:border-[var(--sys-focus)] focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-[var(--sys-band)] disabled:cursor-not-allowed disabled:border-[var(--sys-line)] disabled:bg-[var(--sys-off)] disabled:text-[var(--sys-ink-off)] aria-invalid:border-[var(--sys-crit)] aria-invalid:focus-visible:outline-[color-mix(in_oklab,var(--sys-crit)_24%,transparent)]",
        className
      )}
      {...props}
    />
  )
})

const Limited = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea"> & { maxLength: number }>(function Limited(props, ref) {
  const [field, room] = useRoom(props, props.maxLength)
  return <><Box {...props} {...field} ref={ref} />{room}</>
})
/** With `maxLength` it says how much room is left once the end is near. */
const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function Textarea({ maxLength, ...props }, ref) {
  return maxLength != null && maxLength >= 0 ? <Limited {...props} maxLength={maxLength} ref={ref} /> : <Box {...props} ref={ref} />
})

export { Textarea }
