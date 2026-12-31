import { ensure, identifier } from "./money.ts"

const required = {
  adjust: ["inventory.adjust", "inventory.adjust.write"],
  correct: ["inventory.adjust", "inventory.adjust.write", "inventory.cost.read"],
  damage: ["inventory.writeoff"],
  override: ["orders-pos.read", "orders-pos.write", "orders-pos.price.override"],
  credit: ["orders-pos.read", "orders-pos.write", "orders-pos.credit.issue"],
  void: ["orders-pos.read", "orders-pos.write", "orders-pos.void"],
  approvePrice: ["pricing.approve"],
  approvePurchase: ["purchasing.approve"],
} as const

export type Access = { actor: string; grants: readonly string[]; verified?: string }
export function authorize(access: Access | null, action: keyof typeof required) {
  ensure(access && identifier(access.actor) && Object.hasOwn(required, action), "denied")
  const grants = required[action]
  ensure(grants.every(grant => access.grants.includes(grant)), "missing grant")
  if (action !== "approvePrice" && action !== "approvePurchase") {
    ensure(access.verified === (action === "correct" ? "inventory.adjust.write" : grants.at(-1)), "step-up required")
  }
  return access.actor
}

const fields = {
  inventory: ["warehouse lot serial expires_at on_hand reserved available threshold condition price_minor", "unit_cost_minor valuation_minor"],
  pricing: ["book_id channel proposal_id price_minor starts_on ends_on maker checker", "floor_minor landed_minor buy_minor"],
  purchasing: ["supplier_id name order_id line_id quantity received demand_id receipt_id shipment_id container tracking maker checker", "buy_minor"],
  "orders-pos": ["stage lineId quantity unitMinor netMinor taxMinor discountMinor totalMinor", "cost_basis_minor margin_bps discount_floor_minor"],
} as const

// Project one flat row. Arbitrary nested metadata never reaches the wire, even for finance.
export function project(area: keyof typeof fields, row: Record<string, unknown>, access: Access | null) {
  ensure(access && identifier(access.actor) && access.grants.includes(area + ".read"), "denied")
  const [visible, costs] = fields[area]
  const allow = access.grants.includes(area === "orders-pos" ? "orders-pos.margin.read" : area + ".cost.read")
  const result: Record<string, string | null> = {}
  for (const key of ("id sku currency status " + visible + (allow ? " " + costs : "")).split(" ")) {
    if (!Object.hasOwn(row, key)) continue
    const value = row[key]
    if (typeof value === "bigint") result[key] = String(value)
    else if (typeof value === "string" || value === null) result[key] = value
  }
  return result
}
