// origin: siso build. A tall corner of a room with things of the shelf in it, each as large as it is. Only where the panel is tall: a phone shows one thing.
import type { CSSProperties } from "react";
import type { StagePic } from "../../lib/scenery.ts";
import type { cornerOf } from "../../room.ts";
import { StageGround, standOf } from "../kit/stage.tsx";
import { Shape } from "./room.tsx";
/** About how many pixels the panel is high on a computer: which size of each picture is asked for. */
const HIGH = 833;
export function CornerView({ stage, things }: { stage: StagePic; things: ReturnType<typeof cornerOf> }) {
  const tall = stage.corner!.tall;
  return (
    <span aria-hidden="true" className="sh-corner absolute inset-0 max-lg:hidden" data-corner style={{ "--tall": tall, "--stand": standOf(stage) } as CSSProperties}>
      <StageGround stage={stage} sizes="(min-width: 1024px) 560px, 1px" />
      {things.map(({ x, y, piece, on }) => (
        <span key={piece.variant.id} className="rm-spot" data-on="" data-wall={piece.stand.hung || undefined} data-top={on} style={{ "--x": x, "--y": y } as CSSProperties}>
          <span className="rm-thing"><Shape piece={piece} across={tall} room={HIGH} late /></span>
        </span>
      ))}
    </span>
  );
}
