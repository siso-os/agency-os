// uihub: siso:kit-base-ui (shadcn:input,)
// The shadcn Input both apps had, letter for letter (unit K2): Base UI's input with her Tailwind keys, ui/themes/<app>.
import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "../cn.ts"
import "../field/cut.css"
import { useRoom } from "./room.tsx"

type Props = React.ComponentProps<"input">

function Input(props: Props) {
  const { type = 'text', maxLength } = props
  return maxLength != null && maxLength >= 0 && /^(text|search|url|email|tel)$/i.test(type)
    ? <Limited {...props} maxLength={maxLength}/> : <Box {...props}/>
}

function Limited(props: Props & {maxLength: number}) {
  const [field, room] = useRoom(props, props.maxLength)
  return <><Box {...props} {...field}/>{room}</>
}

function Box({ className, type, ...props }: Props) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "kit-cut h-8 max-sm:h-11 w-full min-w-0 rounded-[var(--sys-radius-control)] border border-[var(--sys-line-strong)] bg-[var(--sys-field)] px-2.5 py-1 text-base file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:not-disabled:not-aria-invalid:not-focus-visible:border-[var(--sys-ink-muted)] focus-visible:border-[var(--sys-focus)] focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-[var(--sys-band)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-[var(--sys-line)] disabled:bg-[var(--sys-off)] disabled:text-[var(--sys-ink-off)] aria-invalid:border-[var(--sys-crit)] aria-invalid:focus-visible:outline-[color-mix(in_oklab,var(--sys-crit)_24%,transparent)] md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
