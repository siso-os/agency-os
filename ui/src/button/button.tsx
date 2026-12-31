// uihub: siso:kit-base-ui (arc:button,)
// The one Button both apps import (LANE-6-UI.md section 3, unit K1): shadcn's variant and size names, which every caller in
// both apps passes, and Arc's `loading`. Phase A keeps each app's look (section 6: no visible change). Her app draws
// shadcn's Base UI button from buttonVariants (her Tailwind keys, ui/themes/model). The Operator draws Arc's button
// (./arc.tsx: the press, a label that morphs in place when it changes, a spinner that keeps focus) at the size and colour
// its old kit/ui/button mapped each name to. Phase B moves her app onto Arc's look and drops the switch (./app.ts).
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { isValidElement, useCallback, useRef, type MouseEvent } from "react"

import { cn } from "../cn.ts"
import { follow, useTouch, useWorks, went, type Answer } from "../touch/index.ts"
import { useAct } from "./use-act.ts"
import "./button.css"

const buttonVariants = cva(
  // The border COLOUR belongs to the variants, not the base. Held in the base,
  // `border-transparent` compiled after `border-input`, so it won and every
  // outline button painted a 1px transparent edge (measured 2026-09-17: the
  // dashboard's Edit profile read as plain text, `borderTopColor` rgba(0,0,0,0)).
  // The base keeps only the width; each variant below says what colour it is. The light on it, its shadow, the press and
  // the focus ring are ./button.css (layer kit), so a page can still say otherwise. Every colour is a role.
  "kit-button group/button inline-flex shrink-0 items-center justify-center rounded-lg border bg-clip-padding text-sm font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:text-[var(--sys-ink-off)] data-off:text-[var(--sys-ink-off)] aria-invalid:border-[var(--sys-crit)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "kit-button-main border-[var(--sys-edge-action)] bg-primary text-primary-foreground hover:bg-[var(--sys-action-hover)] disabled:border-transparent data-off:border-transparent disabled:bg-[var(--sys-off)] data-off:bg-[var(--sys-off)]",
        outline:
          "kit-button-edge border-[var(--sys-edge)] bg-[var(--sys-control)] text-foreground hover:bg-[var(--sys-control-hover)] aria-expanded:bg-[var(--sys-control-hover)] disabled:border-[var(--sys-edge-soft)] data-off:border-[var(--sys-edge-soft)] disabled:bg-transparent data-off:bg-transparent",
        secondary:
          "kit-button-soft border-transparent bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary),var(--comp-foreground)_6%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground disabled:bg-[var(--sys-off)] data-off:bg-[var(--sys-off)]",
        ghost:
          "kit-button-soft border-transparent hover:bg-[var(--sys-surface-hover)] hover:text-foreground aria-expanded:bg-[var(--sys-surface-hover)] aria-expanded:text-foreground",
        destructive:
          "kit-button-danger border-[color-mix(in_oklab,var(--sys-crit)_26%,transparent)] bg-[var(--sys-crit-tint)] text-[var(--sys-crit-ink)] hover:bg-[color-mix(in_oklab,var(--sys-crit-tint),var(--sys-crit)_9%)] disabled:border-transparent data-off:border-transparent disabled:bg-[var(--sys-off)] data-off:bg-[var(--sys-off)]",
        link: "border-transparent text-primary underline-offset-4 hover:underline",
      },
      // Under 640 px (Tailwind's max-sm, the kit's phone width) every size is at least 44 px each way, a finger's floor
      // on a phone; above it every size is as it was. xs and sm (and their icons) were left at 24 and 28 px there, and a
      // partner's page check failed 51 of 86 pages on them (15 Nov), so they grow too; their type stays its own size.
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 max-sm:h-11 max-sm:min-w-11",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3 max-sm:h-11 max-sm:min-w-11",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5 max-sm:h-11 max-sm:min-w-11",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 max-sm:h-11 max-sm:min-w-11",
        icon: "size-8 max-sm:size-11",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3 max-sm:size-11",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg max-sm:size-11",
        "icon-lg": "size-9 max-sm:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// The kit has one look (shadcn's Base UI button on the token theme), so the source kit's board branch
// (Arc's button, chosen by app.ts) is not copied.
type ButtonProps = Omit<ButtonPrimitive.Props, "ref"> & VariantProps<typeof buttonVariants> & {
  ref?: ButtonPrimitive.Props["ref"]
  /** Its work is going on: it cannot be pressed again, keeps its width and the focus, and a ring turns inside it. Give the same to every button that
      waits for that work: the ring turns in the one that was pressed, and the others are quiet until it is done. */
  busy?: boolean
  /** What it does, when it can say how that went: `true` draws a tick in it, `false` or the reason in words shakes it and says so, and until then
      the ring turns. An `onClick` that returns a promise turns the ring too, and says nothing about how it went. */
  act?: () => Answer | Promise<Answer>
  /** It cannot be done yet: the button looks off, and a press shakes it and does this instead, such as going to the field that is still empty. */
  instead?: () => void
  /** Reverse this particular successful act, on this same button, for eight seconds. */
  back?: () => Answer | Promise<Answer>
  /** A deliberate 650 ms press. A string supplies the accessible confirmation question. */
  hold?: boolean | string
}

/** Base UI must be told when what it draws is no real button (a link that looks like one), or that link says type="button" and
 *  Space does nothing on it. The kit reads it from `render`, so nobody has to remember; a caller may still say otherwise. */
const isReal = (render: ButtonProps["render"]) => !isValidElement(render) || typeof render.type !== "string" || render.type === "button"

function Button(props: ButtonProps) {
  return props.act && (props.back || props.hold) ? <Action {...props} work={props.act} /> : <Plain {...props} />
}

function Action({ work, act: _act, back, hold, children, busy, disabled, instead, ...props }: ButtonProps & { work: NonNullable<ButtonProps["act"]> }) {
  const state = useAct(work, back, hold, !!(busy || disabled || instead))
  return <Plain {...props} disabled={disabled} busy={busy} instead={instead}
    {...state.events} aria-label={state.label ?? props["aria-label"]} aria-live="polite"
    aria-busy={state.waiting || undefined} aria-disabled={state.waiting || props["aria-disabled"]}
    data-reverse={state.seconds || undefined} data-hold={state.hold ? "" : undefined}
  >{state.seconds && !state.waiting ? <span className="kit-back" aria-hidden="true">{state.seconds}</span> : null}{state.label ?? children}</Plain>
}

function Plain({ back: _back, hold: _hold, className, variant = "default", size = "default", busy = false, act, instead, onClick, disabled, focusableWhenDisabled, ref, ...props }: ButtonProps) {
  const own = useRef<HTMLElement>(null), going = useRef(false)
  const both = useCallback((el: HTMLButtonElement | null) => { own.current = el; if (typeof ref === "function") return ref(el); if (ref) ref.current = el; return undefined }, [ref])
  useTouch(); useWorks(own, busy)
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    const el = event.currentTarget
    if (instead) { event.preventDefault(); went(el, "no"); instead(); return }
    if (act) {
      if (going.current) return
      const said = act()
      if (isPromise(said)) { going.current = true; void follow(el, said, true).finally(() => { going.current = false }) }
      else if (said !== undefined) went(el, said === true ? "done" : "no", typeof said === "string" ? said : undefined)
      return
    }
    const said: unknown = (onClick as ((event: MouseEvent<HTMLButtonElement>) => unknown) | undefined)?.(event)
    if (isPromise(said)) void follow(el, said)
  }
  return (
    <ButtonPrimitive
      data-slot="button"
      nativeButton={isReal(props.render)}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
      ref={both}
      data-waits={busy && !disabled ? "" : undefined}
      {...(instead ? { "data-off": "", "aria-disabled": true } : null)}
      disabled={disabled || busy}
      focusableWhenDisabled={focusableWhenDisabled || (busy && !disabled)}
      onClick={act || instead || onClick ? (press as ButtonPrimitive.Props["onClick"]) : undefined}
    />
  )
}
const isPromise = (one: unknown): one is Promise<Answer> => !!one && typeof (one as Promise<Answer>).then === "function"

export { Button, buttonVariants }
