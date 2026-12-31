// uihub: siso:kit-base-ui (shadcn:badge,)
// Her shadcn Badge (Base UI useRender), moved from apps/streaming/src/ui in unit K1 with its look: her Tailwind keys (ui/themes/model).
// Arc's badge look comes with Phase B (LANE-6-UI.md section 6); the Operator has no badge yet.
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../cn.ts"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-clip rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium tracking-[-0.01em] whitespace-nowrap transition-colors has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "border-[var(--sys-edge-action)] bg-primary text-primary-foreground [a]:hover:bg-[var(--sys-action-hover)]",
        secondary:
          "border-[var(--sys-edge-soft)] bg-secondary text-secondary-foreground [a]:hover:bg-[var(--sys-surface-hover)]",
        destructive:
          "border-[color-mix(in_oklab,var(--sys-crit)_20%,transparent)] bg-[var(--sys-crit-tint)] text-[var(--sys-crit-ink)]",
        outline:
          "border-[var(--sys-edge)] text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted/50 hover:text-muted-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
