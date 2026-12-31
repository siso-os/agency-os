import { StatusDot } from "../arc/status-dot/status-dot"

const ROWS = [["Payments", "online", "Working"], ["Messages", "degraded", "Slow since 9:40"], ["Search", "busy", "Being updated"], ["Backups", "away", "Asleep until midnight"], ["Old site", "offline", "Switched off"]]

export default () => <ul style={{ display: "grid", gap: 0, width: 400, maxWidth: "100%", margin: 0, padding: 0, listStyle: "none", fontSize: 16 }}>{ROWS.map(([name, status, says]) => <li key={name} style={{ display: "flex", justifyContent: "space-between", padding: "14px 0", borderBottom: "1px solid var(--arc-border)" }}>{name}<StatusDot status={status} label={says} /></li>)}</ul>
