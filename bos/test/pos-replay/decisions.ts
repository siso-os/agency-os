// Check authorization before revealing even a previously issued receipt.
export function settlement(currentWriter: boolean, authorized: boolean, exists: boolean, matches: boolean) {
  if (!currentWriter || !authorized) return "refuse";
  if (!exists) return "apply";
  return matches ? "replay" : "refuse";
}

export type Status = "pending" | "in_flight" | "confirmed" | "failed" | "unknown";

export function dispatch(state: Status, printer: boolean, approvedDuplicate: boolean) {
  if (state === "pending" && !approvedDuplicate) return "original";
  if (state === "unknown" && printer && approvedDuplicate) return "duplicate";
  return "hold";
}
