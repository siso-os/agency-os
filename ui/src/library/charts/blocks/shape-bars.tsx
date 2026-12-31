// origin: Evil Charts' four bar blocks (isometric, grid, monospace, hover trace; MIT, evilcharts.com), written again as one
// chart that takes the reader's rows, colours and formats, and that a finger and the keyboard can walk.
import { motion, useReducedMotion, useMotionValueEvent, useSpring } from "framer-motion";
import { useContext, useId, useState } from "react";
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFormat } from "../ui/tooltip";

export type BarShape = "solid" | "squares" | "needles" | "trace";
export interface ShapeBarsRow { id: string; name: string; value: number | null }
export interface ShapeBarsProps {
  rows: ShapeBarsRow[];
  shape: BarShape;
  color?: string;
  /** The one that stands out: the largest when left out. `null` for none. */
  mark?: string | null;
  markColor?: string;
  tick?: (name: string) => string;
  onPick?: (id: string) => void;
  still?: boolean;
}
interface Drawn { x?: number; y?: number; width?: number; height?: number; index?: number }

const DEPTH = 10, CELL = 12, GAP = 2;

export function LibShapeBars({ rows, shape, color = "var(--sys-series-1)", mark, markColor = "var(--sys-ok)", tick, onPick, still }: ShapeBarsProps) {
  const id = useId().replace(/:/g, ""), quiet = useReducedMotion() || still, say = useContext(ChartFormat) ?? ((value: number) => String(value));
  const [at, setAt] = useState<number | null>(null);
  const best = rows.reduce((top, row, i) => ((row.value ?? -Infinity) > (rows[top]?.value ?? -Infinity) ? i : top), 0);
  const marked = mark === null ? -1 : mark === undefined ? best : rows.findIndex((row) => row.id === mark);
  const on = at ?? (marked >= 0 ? marked : best), shown = rows[on]?.value ?? 0;
  const spring = useSpring(shown, { stiffness: 110, damping: 20 }), [line, setLine] = useState(shown);
  useMotionValueEvent(spring, "change", setLine);
  const see = (index: number | null) => { setAt(index); const next = rows[index ?? (marked >= 0 ? marked : best)]?.value ?? 0; if (quiet) setLine(next); else spring.set(next); };

  const draw = ({ x = 0, y = 0, width = 0, height = 0, index = 0 }: Drawn) => {
    const row = rows[index]!, active = index === on, lit = index === marked;
    // A bar under nought comes with a height below zero: it is drawn from its top edge all the same.
    const top = Math.min(y, y + height), tall = Math.abs(height), body = { x, y: top, width, height: tall };
    const grow = quiet ? {} : { initial: { scaleY: 0, opacity: 0 }, animate: { scaleY: 1, opacity: 1 }, transition: { duration: .55, delay: Math.min(index, 20) * .05, ease: [.16, 1, .3, 1] as const }, style: { transformBox: "fill-box" as const, transformOrigin: "50% 100%" } };
    const said = `${row.name}: ${row.value === null ? "–" : say(row.value)}`;
    const reach = { tabIndex: 0, role: onPick ? "button" : "img", "aria-label": said, onFocus: () => see(index), onBlur: () => see(null), onPointerEnter: () => see(index),
      ...(onPick ? { onClick: () => onPick(row.id), onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick(row.id); } }, style: { cursor: "pointer" } } : {}) };
    const area = <rect x={x - 2} y={0} width={width + 4} height={top + tall} fill="transparent" />;
    if (tall < .5) return <g key={row.id} {...reach}>{area}</g>;
    if (shape === "squares") {
      const size = Math.min(CELL - GAP, Math.max(3, width - 2)), step = size + GAP, left = x + (width - size) / 2;
      // Never more than eighty: past that they are a texture, not a count.
      const full = Math.max(1, Math.min(80, Math.floor(tall / step)));
      return <g key={row.id} {...reach}>{area}{Array.from({ length: full }, (_, i) => <motion.rect key={i} x={left} y={top + tall - (i + 1) * step + GAP} width={size} height={size} rx={1.5} fill={lit ? markColor : color} fillOpacity={at === null || active ? 1 : .35}
        {...(quiet ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { delay: Math.min(index, 20) * .03 + i * .018, duration: .15 } })} />)}</g>;
    }
    if (shape === "needles") return (
      <g key={row.id} {...reach}>{area}
        <motion.rect {...body} fill={lit ? markColor : color} initial={false} animate={{ scaleX: active ? 1 : .1 }} transition={quiet ? { duration: 0 } : { type: "spring", stiffness: 200, damping: 25 }} style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }} />
        {active ? <text x={x + width / 2} y={top - 7} textAnchor="middle" className="kit-chart-said">{say(row.value ?? 0)}</text> : null}
      </g>
    );
    if (shape === "trace") return <g key={row.id} {...reach}>{area}<motion.g {...grow}><rect {...body} rx={4} fill={color} fillOpacity={active ? 1 : .22} style={{ transition: "fill-opacity 200ms" }} /></motion.g></g>;
    const deep = Math.min(DEPTH, width * .5), paint = lit ? "mark" : "base";
    return (
      <g key={row.id} {...reach}>{area}
        <motion.g {...grow}>
          <polygon points={`${x + width},${top} ${x + width + deep},${top - deep} ${x + width + deep},${top + tall - deep} ${x + width},${top + tall}`} fill={`url(#${id}-side-${paint})`} />
          <polygon points={`${x},${top} ${x + width},${top} ${x + width + deep},${top - deep} ${x + deep},${top - deep}`} fill={`url(#${id}-top-${paint})`} />
          <rect {...body} fill={`url(#${id}-front-${paint})`} /><rect {...body} fill={`url(#${id}-hatch)`} />
        </motion.g>
        {active ? <text x={x + width / 2} y={top - deep - 6} textAnchor="middle" className="kit-chart-said">{say(row.value ?? 0)}</text> : null}
      </g>
    );
  };

  const paints = [["base", color], ["mark", markColor]] as const;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows.map((row) => ({ ...row, value: row.value ?? 0 }))} margin={{ top: 30, right: shape === "solid" ? 16 : 4, left: 4, bottom: 0 }} barCategoryGap={rows.length > 16 ? "12%" : "25%"} onMouseLeave={() => see(null)}
        onMouseMove={(state) => { if (state?.activeTooltipIndex != null) see(Number(state.activeTooltipIndex)); }}>
        <defs>
          {paints.map(([name, paint]) => [
            <linearGradient key={`f${name}`} id={`${id}-front-${name}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={paint} /><stop offset="100%" stopColor={paint} stopOpacity={.82} /></linearGradient>,
            <linearGradient key={`t${name}`} id={`${id}-top-${name}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={paint} stopOpacity={.62} /><stop offset="100%" stopColor={paint} stopOpacity={.5} /></linearGradient>,
            <linearGradient key={`s${name}`} id={`${id}-side-${name}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={paint} stopOpacity={.42} /><stop offset="100%" stopColor={paint} stopOpacity={.3} /></linearGradient>,
          ])}
          <pattern id={`${id}-hatch`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--sys-surface)" strokeWidth="1" strokeOpacity=".22" /></pattern>
        </defs>
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={10} tickFormatter={tick} interval="preserveStartEnd" minTickGap={8} />
        <YAxis hide domain={[(low: number) => Math.min(0, low), "dataMax"]} />
        <Tooltip cursor={false} content={() => null} />
        <Bar dataKey="value" isAnimationActive={false} shape={(props: unknown) => draw(props as Drawn)} activeBar={false} />
        {shape === "trace" ? <ReferenceLine y={line} stroke="var(--sys-ink)" strokeDasharray="3 3" label={({ viewBox }: { viewBox?: { x?: number; y?: number } }) => {
          const text = say(shown), left = viewBox?.x ?? 0, up = viewBox?.y ?? 0;
          return <g pointerEvents="none"><rect x={left} y={up - 10} width={text.length * 7.4 + 14} height={20} rx={5} fill="var(--sys-ink)" /><text x={left + 7} y={up + 4} fill="var(--sys-surface)" className="kit-chart-said" data-on-ink="">{text}</text></g>;
        }} /> : null}
      </BarChart>
    </ResponsiveContainer>
  );
}
