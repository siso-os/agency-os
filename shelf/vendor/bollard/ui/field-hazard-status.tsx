"use client"

// Bollard UI — field-hazard-status · MIT licence · https://bollard-ui.vercel.app/components/field-hazard-status

import * as React from "react"
import { CircleCheck, Loader2, ShieldAlert, TriangleAlert } from "lucide-react"

import { cn } from "../lib/utils"

import { type FieldValidationState } from "../field-hazard-status/validation-state"

export type { FieldValidationState } from "../field-hazard-status/validation-state"
export { mapFieldState } from "../field-hazard-status/validation-state"
export {
  BlastRadiusChip,
  ConsequenceBoard,
  ConsequenceSentence,
  IrreversibilityMeter,
  RadiusDiff,
} from "../field-hazard-status/consequence"

/** Shared input chrome for Bollard security fields. */
export const fieldControlClass =
  "h-9 w-full min-w-0 rounded-lg border bg-transparent px-3 text-base shadow-xs outline-none transition-[color,box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 data-[state=warning]:border-warning/70 dark:data-[state=warning]:border-warning/70 data-[state=failed]:border-destructive/70 dark:data-[state=failed]:border-destructive/70 data-[state=passed]:border-success/55 dark:data-[state=passed]:border-success/55"

/** One-tap Fix / Use / Trim control next to a finding. */
export const fieldFixClass =
  "inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-warning/40 bg-background/80 px-2 text-[11px] font-medium text-warning-text outline-none transition-colors hover:bg-warning/10 focus-visible:ring-[3px] focus-visible:ring-ring/50 "

/** Solid correction rail — the one mark these fields share. Text still carries the meaning. */
function CorrectionRail({ state }: { state: FieldValidationState }) {
  if (state !== "failed" && state !== "warning" && state !== "passed") return null
  return (
    <span
      aria-hidden
      className={cn(
        "mt-0.5 w-0.5 shrink-0 self-stretch rounded-full",
        state === "failed" && "bg-destructive ",
        state === "warning" && "bg-warning ",
        state === "passed" && "bg-success ",
      )}
    />
  )
}

/**
 * Compact status card with sparse hazard stripes (warning/failed only).
 * Conveys severity with icon + text, never colour alone.
 */
export function FieldHazardStatus({
  state,
  title,
  detail,
  className,
  summaryRef,
  children,
}: {
  state: FieldValidationState
  title: string
  detail?: string
  className?: string
  /** Focus target after Apply / Fix-all style actions. */
  summaryRef?: boolean
  children?: React.ReactNode
}) {
  const Icon =
    state === "checking" ? Loader2 : state === "passed" ? CircleCheck : state === "warning" ? TriangleAlert : ShieldAlert

  return (
    <div
      data-hazard-status={state}
      data-summary={summaryRef ? "" : undefined}
      tabIndex={summaryRef ? -1 : undefined}
      className={cn(
        "relative flex items-stretch gap-3 rounded-lg bg-muted/40 px-3 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <CorrectionRail state={state} />
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          state === "checking" && "animate-spin text-muted-foreground motion-reduce:animate-none",
          state === "passed" && "text-success-text ",
          state === "warning" && "text-warning-text ",
          state === "failed" && "text-destructive-text ",
          state === "idle" && "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm font-medium tracking-tight",
            state === "passed" && "text-success-text ",
            state === "warning" && "text-warning-text ",
            state === "failed" && "text-destructive-text ",
          )}
        >
          {title}
        </p>
        {detail && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{detail}</p>}
        {children}
      </div>
    </div>
  )
}

/**
 * Under-field finding row: stripe + icon + message + optional Fix.
 * Prefer short copy; put long explanations in a checklist / popover.
 */
export function FieldNotice({
  state,
  children,
  action,
  icon,
  className,
}: {
  state: Extract<FieldValidationState, "warning" | "failed" | "passed">
  children: React.ReactNode
  action?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}) {
  const DefaultIcon = state === "passed" ? CircleCheck : state === "failed" ? ShieldAlert : TriangleAlert

  return (
    <div
      data-field-notice={state}
      className={cn(
        "flex items-start gap-2.5 py-1 text-xs",
        state === "failed" && "text-destructive-text ",
        state === "warning" && "text-warning-text ",
        state === "passed" && "text-success-text ",
        className,
      )}
    >
      <CorrectionRail state={state} />
      <span aria-hidden className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center [&_svg]:size-3.5">
        {icon ?? <DefaultIcon />}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{children}</span>
        {action}
      </div>
    </div>
  )
}

/** @deprecated Prefer FieldHazardStatus — kept as an alias for password-policy migration. */
export const HazardStatusCard = FieldHazardStatus
