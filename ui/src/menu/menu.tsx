// uihub: siso:kit-base-ui (shadcn:dropdown-menu,)
"use client"

import { Menu as MenuPrimitive } from "@base-ui/react/menu"

import { cn } from "../cn.ts"
import { popupHome } from "../top-layer.ts"
import { usePhoneWidth } from "../pick/phone.ts"
import { pullDown } from "../pick/pull-down.ts"
import { rise } from "../pick/rise.ts"
import "../pick/pick.css"
import { CheckIcon } from "lucide-react"
import "./menu.css"

/** Shuts the menu a finger let go of: Base UI hears Escape, and shuts the innermost one only. */
const shut = (popup: Element | null) => popup?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }))
const pull = (popup: HTMLElement | null) => (popup ? pullDown(() => shut(popup))(popup) : undefined)

function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}


function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  anchor,
  title,
  className,
  children,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "anchor"
  >) {
  const phone = usePhoneWidth()
  return (
    <MenuPrimitive.Portal container={popupHome}>
      {/* The browser's top layer: over a dialog, and cut off by no table (../pick/pick-pop.tsx). On a phone it is a sheet. */}
      <MenuPrimitive.Positioner
        className="kit-pick-at isolate outline-none"
        data-phone={phone || undefined}
        render={<div popover="manual" ref={rise} />}
        onPointerDown={phone ? (event) => { if (event.target === event.currentTarget) shut(event.currentTarget.firstElementChild) } : undefined}
        positionMethod="fixed"
        collisionPadding={8}
        anchor={anchor}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          ref={phone ? pull : undefined}
          data-raised=""
          data-over="" // a sheet under it leaves Escape and a press beside it to the menu
          data-slot="dropdown-menu-content"
          className={cn("kit-pick kit-menu outline-none", className)}
          {...props}
        >
          {phone && title ? <p className="kit-menu-head">{title}</p> : null}
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean
}) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "kit-pick-group",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean
  variant?: "default" | "destructive"
}) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "kit-menu-row",
        className
      )}
      {...props}
    />
  )
}





function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "kit-menu-row",
        className
      )}
      {...props}
    >
      <span
        className="kit-menu-tick"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon
          />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("kit-menu-line", className)}
      {...props}
    />
  )
}


export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator
}
