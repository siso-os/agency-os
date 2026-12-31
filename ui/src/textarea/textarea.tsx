// uihub: siso:kit-base-ui (shadcn:textarea,)
// shadcn/ui textarea primitive (MIT, https://ui.shadcn.com). Registry dependency
// of prompt-kit's prompt-input; same shape as the operator's base-nova set.
// forwardRef from React 18 days (still valid on 19). Moved from apps/streaming/src/ui in unit K2.
// Ours, not shadcn's: the box grows with what is typed (field-sizing: content) but never shrinks under the height its
// empty state drew. An empty box is as tall as its placeholder, and a long placeholder wraps to two or three lines on a
// phone: the first key typed dropped it to one line and pulled the form up under the finger (22 px on the
// ask box at 390 px). The empty height is held as its min-height, measured again when the box is empty and resized.
// It stops growing at not quite half the screen and scrolls inside, so a long text does not push the form's next line and the
// word on its length off a phone (as GitHub's and Linear's boxes do).
import * as React from "react"

import { cn } from "../cn.ts"
import "../field/cut.css"
import { useRoom } from "../input/room.tsx"
import { useHoldEmptyHeight } from "./use-hold-empty-height.ts"

const useBoth = (own: React.RefObject<HTMLTextAreaElement | null>, ref: React.ForwardedRef<HTMLTextAreaElement>) => React.useCallback((node: HTMLTextAreaElement | null) => {
  own.current = node
  if (typeof ref === "function") ref(node)
  else if (ref) ref.current = node
}, [own, ref])

const Box = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function Textarea(
  { className, ...props },
  ref
) {
  const own = React.useRef<HTMLTextAreaElement | null>(null)
  useHoldEmptyHeight(own)
  const setRef = useBoth(own, ref)
  return (
    <textarea
      ref={setRef}
      data-slot="textarea"
      className={cn(
        "kit-cut flex field-sizing-content min-h-16 max-h-[45svh] w-full rounded-[var(--sys-radius-control)] border border-[var(--sys-line-strong)] bg-[var(--sys-field)] px-2.5 py-2 text-sm placeholder:text-muted-foreground hover:not-disabled:not-aria-invalid:not-focus-visible:border-[var(--sys-ink-muted)] focus-visible:border-[var(--sys-focus)] focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-[var(--sys-band)] disabled:cursor-not-allowed disabled:border-[var(--sys-line)] disabled:bg-[var(--sys-off)] disabled:text-[var(--sys-ink-off)] aria-invalid:border-[var(--sys-crit)] aria-invalid:focus-visible:outline-[color-mix(in_oklab,var(--sys-crit)_24%,transparent)]",
        className
      )}
      {...props}
    />
  )
})

// In a form a long text is kept whole, and the form does not send until it fits: the browser's own check says why. Outside
// one nothing would hold it back, so the box stops at its limit and the label says how much did not fit.
const Limited = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea"> & { maxLength: number }>(function Limited(props, ref) {
  const [field, room, over] = useRoom(props, props.maxLength)
  const own = React.useRef<HTMLTextAreaElement | null>(null), [keeps, keep] = React.useState(false)
  const setRef = useBoth(own, ref), wrong = keeps ? over : ''
  React.useLayoutEffect(() => { const form = own.current?.form; keep(!!form && !form.noValidate) }, [])
  React.useLayoutEffect(() => { own.current?.setCustomValidity(wrong) }, [wrong])
  return <><Box {...props} {...field} ref={setRef} maxLength={keeps ? undefined : props.maxLength} aria-invalid={wrong ? true : props['aria-invalid']} />{room}</>
})

/** With `maxLength` it says how much room is left once the end is near, and how many characters are too many. */
const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function Textarea({ maxLength, ...props }, ref) {
  return maxLength != null && maxLength >= 0 ? <Limited {...props} maxLength={maxLength} ref={ref} /> : <Box {...props} ref={ref} />
})

export { Textarea }
