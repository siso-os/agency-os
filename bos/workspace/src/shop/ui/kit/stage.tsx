// origin: siso build. The photographed place a thing stands on: a worktop, a floor, a table. On a tall panel all of it is there; of a strip only
// the part around where things stand, so nothing floats in front of a wall.
import type { StagePic } from "../../lib/scenery.ts";
import { srcOf, widthsOf } from "../../lib/images.ts";
import { cn } from "./cn.ts";
/** How far up things stand on it, in parts of its height: `strip` for a wide, low panel. */
export const standOf = (stage: StagePic): number => (typeof stage.src === "string" ? undefined : stage.src.stand) ?? 2;
/** Of a strip about a sixth as high as the whole photo, the slice whose foot is just under where things stand. */
const slice = (stand: number) => Math.min(100, Math.max(0, Math.round((84 - stand) / 0.825)));
export function StageGround({ stage, sizes, strip = false, className }: { stage: StagePic; sizes: string; strip?: boolean; className?: string }) {
  const one = typeof stage.src === "string" ? { src: stage.src } : stage.src, src = stage.own ? srcOf(one.src) ?? one.src : one.src, [x, y] = (one.at ?? "50% 80%").split(" ");
  return <img src={src} srcSet={one.srcSet ?? widthsOf(src)} sizes={sizes} width={one.width} height={one.height} alt="" loading={strip ? "eager" : "lazy"} decoding="async" className={cn("pointer-events-none absolute inset-0 size-full object-cover", className)} data-stage={stage.kind} style={{ objectPosition: strip || (stage.own && one.stand) ? `${x} ${slice(standOf(stage))}%` : `${x} ${y}` }} />;
}
