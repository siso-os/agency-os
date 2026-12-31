// origin: siso build. How far a target is, as a bar with its words for whoever cannot see it.
export function Filled({ bps, label }: { bps: number; label: string }) { return <span className="ws-bar" data-tone={bps >= 10_000 ? 'ok' : undefined} role="img" aria-label={label}><i style={{ inlineSize: `${Math.min(100, bps / 100)}%` }} /></span> }
/** Where the business is, or where this screen is. */
export const zoneOf = (zone: string | undefined) => zone || Intl.DateTimeFormat().resolvedOptions().timeZone
