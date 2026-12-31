import { currency, ensure, identifier, minor } from "./money.ts"

export type DemandLine = { supplier: string; lineId: string; sku: string; qty: bigint; buy: bigint }
export type Purchase = {
  sale: string; supplier: string; currency: string; maker: string; checker?: string
  status: "draft" | "approved" | "sent" | "partial" | "received" | "closed" | "cancelled"
  lines: DemandLine[]; receipts: { id: string; lineId: string; qty: bigint }[]
}

export function syncDrafts(prior: Purchase[], sale: string, code: string, maker: string, lines: DemandLine[]) {
  identifier(sale)
  identifier(maker)
  currency(code)
  const groups = new Map<string, DemandLine[]>()
  for (const line of lines) {
    const key = identifier(line.supplier), group = groups.get(key) ?? []
    identifier(line.lineId)
    identifier(line.sku)
    minor(line.qty, 1n)
    minor(line.buy)
    ensure(!group.some(l => l.lineId === line.lineId), "duplicate purchase line")
    group.push({ ...line })
    groups.set(key, group)
  }
  const next = prior.map((p): Purchase => {
    if (p.sale !== sale || p.status === "cancelled") return p
    ensure(p.status === "draft", "purchase already approved")
    const demand = groups.get(p.supplier)
    groups.delete(p.supplier)
    return demand ? { ...p, currency: code, maker, lines: demand } : { ...p, status: "cancelled" }
  })
  for (const [supplier, group] of groups)
    next.push({ sale, supplier, currency: code, maker, status: "draft", lines: group, receipts: [] })
  return next
}

export function purchase(p: Purchase, change: { action: "approve"; actor: string } |
  { action: "send" | "close" | "cancel" } | { action: "receive"; id: string; lineId: string; qty: bigint }): Purchase {
  switch (change.action) {
    case "approve":
      ensure(p.status === "draft" && p.maker !== identifier(change.actor), "independent approval required")
      return { ...p, status: "approved", checker: change.actor }
    case "send":
      ensure(p.status === "approved", "approval required")
      return { ...p, status: "sent" }
    case "cancel":
      ensure(["draft", "approved", "sent"].includes(p.status), "cannot cancel")
      return { ...p, status: "cancelled" }
    case "close":
      ensure(p.status === "received", "not received")
      return { ...p, status: "closed" }
    case "receive": {
      const { id, lineId, qty } = change
      identifier(id)
      minor(qty, 1n)
      const prior = p.receipts.find(r => r.id === id)
      if (prior) {
        ensure(prior.lineId === lineId && prior.qty === qty, "receipt conflict")
        return p
      }
      ensure(["sent", "partial"].includes(p.status) && p.lines.some(l => l.lineId === lineId), "invalid receipt")
      const receipts = [...p.receipts, { id, lineId, qty }]
      const remaining = p.lines.map(l => minor(l.qty - receipts.reduce((n, r) => r.lineId === l.lineId ? n + r.qty : n, 0n)))
      return { ...p, receipts, status: remaining.some(Boolean) ? "partial" : "received" }
    }
  }
}
