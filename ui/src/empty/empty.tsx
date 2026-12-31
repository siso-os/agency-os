// uihub: siso:empty-state
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../cn.ts"

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border-dashed p-6 text-center text-balance",
        className
      )}
      {...props}
    />
  )
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-header"
      className={cn("flex max-w-sm flex-col items-center gap-2", className)}
      {...props}
    />
  )
}

const emptyMediaVariants = cva(
  "mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "flex size-12 shrink-0 items-center justify-center rounded-[var(--sys-radius-panel)] border border-[var(--sys-line)] bg-[var(--sys-surface-sunken)] text-foreground [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

/** The element an empty state's title renders: a heading level, or "div" where it must not be a heading. */
type EmptyTitleTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "div"

/** The empty state's title is a heading (h2 unless `as` says otherwise), so a page that is only an empty state still
 *  says what it is: a reader's list of headings and the page check (pagecheck.js) both find it. A page whose whole
 *  content is the empty state gives it the page's h1 (`as="h1"`). It looks the same at every level (m-0: no heading
 *  margin, with or without Tailwind's reset). */
function EmptyTitle({ className, as: Tag = "h2", ...props }: React.ComponentProps<"h2"> & { as?: EmptyTitleTag }) {
  return (
    <Tag
      data-slot="empty-title"
      className={cn(
        "cn-font-heading m-0 text-sm font-medium tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <div
      data-slot="empty-description"
      className={cn(
        "text-balance text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        className
      )}
      {...props}
    />
  )
}


export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyMedia,
}
