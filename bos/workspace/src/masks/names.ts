// origin: siso build. What the agents' page is told of the door before every model: how much was hidden and what this house lets out, never a word of it.
export const HIDES = ['name', 'phone', 'email', 'place', 'number'] as const
export type Hides = (typeof HIDES)[number]
export type Many = Partial<Record<Hides, number>>

/** `who`: an agent, `asked` for a question somebody here put, `stranger` for one from the web. */
export interface Hidden { who: string; many: Many; at: number }
export interface Masking { /** What goes out as it is. */ open: Hides[]; /** How much was hidden in the last thirty days, in all and by who read it. */ all: Many; by: Hidden[]; /** There is a model here that can answer whoever writes in the web shop, and whether it does. */ can: boolean; answers: boolean }
export interface MasksSource { look(): Promise<Masking>; set(given: { open?: Hides[]; answers?: boolean }): Promise<Masking> }
export const added = (all: Many, more: Many): Many => { const sum = { ...all }; for (const [is, n] of Object.entries(more) as [Hides, number][]) sum[is] = (sum[is] ?? 0) + n; return sum }
