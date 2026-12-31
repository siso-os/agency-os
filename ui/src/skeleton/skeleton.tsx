// uihub: siso:kit-base-ui (shadcn:skeleton,)
// Her shadcn Skeleton, moved from apps/streaming/src/ui in unit K1 with its look. Arc's skeleton look comes with Phase B.
import type { ComponentProps } from "react"

import { cn } from "../cn.ts"
import "./skeleton.css"

function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("kit-skeleton", className)}
      {...props}
    />
  )
}

export { Skeleton }
