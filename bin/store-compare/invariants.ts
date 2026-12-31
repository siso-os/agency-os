import { hash, type Objects } from "./object-compare.ts";
import type { Row, Table, Issue } from "./snapshot.ts";

export type Policy = {
  documents?: { table: string; key: string; sha256: string };
  ledger?: {
    table: string; transfer: string; leg: string; account: string;
    currency: string; period: string; debit: string; credit: string;
  };
  rooms?: string[];
  tombstones?: string[];
};

function value(row: Row, field: string) {
  const v = row[field]?.value;
  if (v == null || v === "") throw Error("MISSING_FIELD");
  return v;
}

// Exact base-ten sums even when accounts use different fractional precision.
function decimal(input: string) {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(input);
  if (!match) throw Error("INVALID_AMOUNT");
  const fraction = match[3] ?? "";
  return { n: BigInt(match[1]! + match[2]! + fraction), scale: fraction.length };
}
type Amount = ReturnType<typeof decimal>;
function add(a: Amount, b: Amount) {
  const scale = Math.max(a.scale, b.scale);
  const atScale = (v: Amount) => v.n * 10n ** BigInt(scale - v.scale);
  return { n: atScale(a) + atScale(b), scale };
}
export function invariants(tables: Map<string, Table>, blobs: Objects, policy: Policy): Issue[] {
  const issues: Issue[] = [];
  const { documents, ledger } = policy;
  if (documents) {
    const table = tables.get(documents.table);
    if (!table) issues.push({ category: "documents-missing" });
    for (const { row, keyHash } of table?.rows ?? []) {
      const key = row[documents.key]?.value;
      const expected = row[documents.sha256]?.value;
      const present = key && blobs.get(hash(key));
      if (!present || present !== expected) {
        issues.push({ category: present ? "document-digest" : "document-missing", table: documents.table, keyHash });
      }
    }
  }
  if (ledger) {
    const table = tables.get(ledger.table);
    if (!table) issues.push({ category: "ledger-missing" });
    const sums = new Map<string, Amount>();
    const legs = new Set<string>();
    for (const { row, keyHash } of table?.rows ?? []) {
      try {
        const read = (k: string) => value(row, k);
        const leg = hash(JSON.stringify([read(ledger.transfer), read(ledger.leg)]));
        if (legs.has(leg)) issues.push({ category: "duplicate-leg", table: ledger.table, keyHash });
        legs.add(leg);
        const credit = decimal(read(ledger.credit));
        const delta = add(decimal(read(ledger.debit)), { ...credit, n: -credit.n });
        for (const group of [["transfer", read(ledger.transfer), read(ledger.currency)],
          ["account", read(ledger.account), read(ledger.currency), read(ledger.period)]]) {
          const id = hash(JSON.stringify(group));
          sums.set(id, add(sums.get(id) ?? { n: 0n, scale: 0 }, delta));
        }
      } catch {
        issues.push({ category: "ledger-invalid", table: ledger.table, keyHash });
      }
    }
    for (const [keyHash, sum] of sums) {
      if (sum.n !== 0n) issues.push({ category: "unbalanced", table: ledger.table, keyHash });
    }
  }
  for (const table of policy.rooms ?? []) {
    if (!tables.has(table)) issues.push({ category: "room-policy-missing" });
  }
  return issues;
}
