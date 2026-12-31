// origin: a partner's screen, taken over as code and set on the box.
import type { CSSProperties } from "react";
import { Package } from "lucide-react";
import { shotOf } from "../../lib/images.ts";
import { shop } from "../../lib/now.ts";
import { Shape } from "../../shape.tsx";
import { cn } from "../kit/cn.ts";
type Props = { photo: string | null | undefined; alt: string; eager?: boolean; empty?: string; fit?: "contain" | "cover"; className?: string; /** How wide it stands, for a browser to choose the width it needs. */ sizes?: string; /** What it is of: without a picture its shape is drawn. */ of?: { id: string; name: string } };
const shelfOf = (id: string) => { const { goods } = shop(), one = goods.of.get(id); return one && goods.groupBy.get(one.group)?.name; };
/** A picture of a thing in the room it is given. What has none yet is drawn in the colours of the shop; a place for nothing in particular has a box. */
export function Photo({ of, photo, alt, eager = false, empty = "", fit = "contain", className, sizes = "(min-width: 1024px) 260px, 50vw" }: Props) {
  const shot = shotOf(photo);
  if (!shot && of) return <Shape id={of.id} name={of.name} group={shelfOf(of.id)} className={cn("sh-shape", className)} />;
  if (!shot) {
    return (
      <span className="grid size-full content-center justify-items-center gap-2 p-1 text-center text-sm text-mute" data-no-photo>
        <Package aria-hidden="true" strokeWidth={1.5} className="size-[45%] max-h-16 min-h-5 max-w-16 text-mute" />{empty}
      </span>
    );
  }
  const { src, set, ground, scene } = shot;
  return <img src={src} srcSet={set} sizes={set && sizes} alt={alt} data-ground={ground ? (ground === "#ffffff" ? "white" : "own") : undefined} data-scene={scene || undefined} style={ground ? { "--ground": ground } as CSSProperties : undefined} loading={eager ? "eager" : "lazy"} decoding={eager ? "sync" : "async"} fetchPriority={eager ? "high" : undefined}
    className={cn("size-full", fit === "contain" ? "object-contain mix-blend-multiply" : "object-cover", className)} />;
}
