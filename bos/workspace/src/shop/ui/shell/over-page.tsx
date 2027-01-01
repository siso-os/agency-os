import type { ComponentProps } from "react";
import { cn } from "../kit/cn.ts";

/** The one frame for anything that opens over a shop page: a photo up close, what went in the cart, the
    counter. It is the browser's own dialog, so Esc closes it and the page behind stays still on its own. */
export function OverPage({ className, ...rest }: ComponentProps<"dialog">) {
  return <dialog {...rest} className={cn("m-0 max-w-none border-0 p-0 text-ink", className)} />;
}
