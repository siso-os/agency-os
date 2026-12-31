// The month, as the page and GET /month show it, built from rows with no database: Spent (charges only, in pounds),
// the plans' run rate, the next renewal, what was added and cancelled, where the month went by kind, the items, and
// usage apart (billed API money already reached Spent as posted charges; plan tokens are only what they were worth).
import { addMonths, monthBounds, monthLabel, nextRenewal, type Period } from "./dates.ts";
import { toGbpMinor } from "@siso-blocks/host";
import { KINDS, type Kind } from "./importers.ts";
import type { WasteView } from "./waste.ts";
import type { LimitsView } from "./limits.ts";

export type CommitmentRecord = {
  id: string; client: string; source: string; source_id: string; note: string;
  vendor: string; item: string; kind: Kind; period: Period; amount_minor: string; currency: string;
  started_on: string; anchor_on: string; state: "trial" | "active" | "cancelling" | "ended"; ended_on: string | null; usage_key: string;
  created_at?: string; updated_at?: string;
};
export type ChargeRecord = {
  id: string; client: string; source: string; source_id: string; note: string;
  charged_on: string; vendor: string; item: string; kind: Kind; amount_minor: string; currency: string;
  gbp_minor: string | null; fx_rate: string | null; fx_date: string | null; fx_source: string | null; commitment_id: string | null;
};
export type UsageSum = {
  source: string; provider: string; key: string; model: string; billed: boolean; currency: string; client: string;
  tokens_in: string; tokens_out: string; tokens_cache_read: string; tokens_cache_write: string; requests: string; value_minor: string; days: number; last_day: string;
};
export type SourceState = { source: string; month_rows: number; last_day: string | null };
export type Rate = { currency: string; gbp_per_unit: string; day: string };

export const KIND_LABEL: Record<Kind, string> = { plan: "Plans", api: "API tokens", software: "Software", compute: "Compute", other: "Other" };
/** The kit's series colour per kind (data-series). */
export const KIND_SERIES: Record<Kind, number> = { plan: 1, api: 2, software: 4, compute: 5, other: 6 };
/** The usage sources the page always reports on, even when nothing came in. */
export const USAGE_SOURCES: Array<{ source: string; name: string }> = [
  { source: "bifrost", name: "Bifrost" },
  { source: "token-ledger", name: "Token ledger" },
];

export type Money = { minor: string; currency: string };
export type Item = {
  key: string;
  type: "commitment" | "charges";
  kind: Kind;
  vendor: string;
  item: string;
  client: string;
  note: string;
  source: string;
  /** Pence of this month's charges that have a rate; null when none has. */
  gbp_minor: string | null;
  /** How many of this month's charges have no rate yet. */
  no_rate: number;
  /** This month's charges in their own currencies. */
  original: Money[];
  charges: ChargeRecord[];
  commitment: (CommitmentRecord & { next_on: string | null; monthly: Money }) | null;
  /** Plan tokens this seat's usage key used this month, at list price. */
  worth: (Money & { tokens: string; times: number | null }) | null;
};

export type MonthView = {
  month: string;
  label: string;
  today: string;
  current_month: string;
  months: string[];
  spent: { gbp_minor: string; charges: number; no_rate: number; no_rate_original: Money[] };
  by_kind: Array<{ kind: Kind; label: string; series: number; gbp_minor: string; no_rate: number }>;
  plans: { monthly_gbp_minor: string | null; active: number; no_rate: number; trials: Array<{ vendor: string; item: string } & Money & { period: Period }> };
  next_renewal: ({ on: string; vendor: string; item: string } & Money) | null;
  changes: { added: Array<{ vendor: string; item: string; on: string; state: string }>; ended: Array<{ vendor: string; item: string; on: string; state: string }> };
  groups: Array<{ kind: Kind; label: string; series: number; gbp_minor: string; items: Item[] }>;
  usage: {
    billed: UsageSum[];
    plan: UsageSum[];
    sources: Array<SourceState & { name: string }>;
    plan_worth: Money[];
  };
  fx: { on: boolean; source: string | null; error: string | null; unquoted: string[]; rates: Rate[] };
  /** Where the plan tokens were wasted in the month's hours, and who caused it (waste.ts). */
  waste: WasteView;
  /** Each SISO seat's plan limits as last read (limits.ts): now, whatever the month. */
  limits: LimitsView;
};

const sumMoney = (list: Money[]): Money[] => {
  const by = new Map<string, bigint>();
  for (const m of list) by.set(m.currency, (by.get(m.currency) ?? 0n) + BigInt(m.minor));
  return [...by.entries()].map(([currency, minor]) => ({ currency, minor: String(minor) }));
};

/** A commitment's cost per month in its own currency (a year's price over 12, rounded). */
export function monthly(c: Pick<CommitmentRecord, "period" | "amount_minor" | "currency">): Money {
  const a = BigInt(c.amount_minor);
  return { currency: c.currency, minor: String(c.period === "year" ? (a * 2n + 12n) / 24n : a) };
}

/** Pence at the newest known rate, or null when the currency has none yet. */
function gbpNow(m: Money, rates: Map<string, Rate>): bigint | null {
  if (m.currency === "GBP") return BigInt(m.minor);
  const r = rates.get(m.currency);
  return r ? toGbpMinor(m.minor, m.currency, r.gbp_per_unit) : null;
}

const STATE_ORDER = { active: 0, cancelling: 1, trial: 2, ended: 3 } as const;

export function buildMonth(input: {
  month: string;
  today: string;
  charges: ChargeRecord[];
  commitments: CommitmentRecord[];
  usage: UsageSum[];
  sources: SourceState[];
  rates: Rate[];
  fx: { on: boolean; source: string | null; error: string | null; unquoted: string[] };
  waste: WasteView;
  limits: LimitsView;
}): MonthView {
  const { month, today } = input;
  const { first, last } = monthBounds(month);
  const current = today.slice(0, 7);
  const rates = new Map(input.rates.map((r) => [r.currency, r]));

  // Spent: the month's charges, in pounds where a rate is known.
  let spent = 0n;
  let noRate = 0;
  const noRateOriginal: Money[] = [];
  const kindSum = new Map<Kind, { gbp: bigint; noRate: number }>();
  for (const ch of input.charges) {
    const k = kindSum.get(ch.kind) ?? { gbp: 0n, noRate: 0 };
    if (ch.gbp_minor === null) {
      noRate++;
      k.noRate++;
      noRateOriginal.push({ minor: ch.amount_minor, currency: ch.currency });
    } else {
      spent += BigInt(ch.gbp_minor);
      k.gbp += BigInt(ch.gbp_minor);
    }
    kindSum.set(ch.kind, k);
  }
  const by_kind = KINDS.filter((k) => kindSum.has(k)).map((kind) => ({
    kind, label: KIND_LABEL[kind], series: KIND_SERIES[kind], gbp_minor: String(kindSum.get(kind)!.gbp), no_rate: kindSum.get(kind)!.noRate,
  }));

  // Plan tokens per usage key, for a seat's "worth at list price".
  const planUsage = input.usage.filter((u) => !u.billed);
  const worthByKey = new Map<string, { money: Money[]; tokens: bigint }>();
  for (const u of planUsage) {
    const w = worthByKey.get(u.key) ?? { money: [], tokens: 0n };
    w.money.push({ minor: u.value_minor, currency: u.currency });
    w.tokens += BigInt(u.tokens_in) + BigInt(u.tokens_out) + BigInt(u.tokens_cache_read) + BigInt(u.tokens_cache_write);
    worthByKey.set(u.key, w);
  }

  // Items: each commitment live in the month, then the other charges grouped by what they are.
  const items: Item[] = [];
  const chargesByCommitment = new Map<string, ChargeRecord[]>();
  const loose: ChargeRecord[] = [];
  for (const ch of input.charges) {
    if (ch.commitment_id && ch.source === "commitment") chargesByCommitment.set(ch.commitment_id, [...(chargesByCommitment.get(ch.commitment_id) ?? []), ch]);
    else loose.push(ch);
  }
  const live = input.commitments.filter((c) => c.started_on <= last && (c.ended_on === null || c.ended_on >= first || chargesByCommitment.has(c.id)));
  const summarise = (charges: ChargeRecord[]) => {
    let gbp = 0n;
    let has = false;
    let missing = 0;
    for (const ch of charges) {
      if (ch.gbp_minor === null) missing++;
      else {
        gbp += BigInt(ch.gbp_minor);
        has = true;
      }
    }
    return { gbp_minor: has ? String(gbp) : null, no_rate: missing, original: sumMoney(charges.map((ch) => ({ minor: ch.amount_minor, currency: ch.currency }))) };
  };
  for (const c of [...live].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.vendor.localeCompare(b.vendor) || a.item.localeCompare(b.item))) {
    const charges = chargesByCommitment.get(c.id) ?? [];
    const next_on = c.state === "active" ? nextRenewal(c, today) : null;
    let worth: Item["worth"] = null;
    const w = c.usage_key ? worthByKey.get(c.usage_key) : undefined;
    if (w) {
      const total = sumMoney(w.money);
      const one = total.length === 1 ? total[0]! : null;
      const cost = monthly(c);
      const times = one && one.currency === cost.currency && BigInt(cost.minor) > 0n ? Math.round((Number(one.minor) / Number(cost.minor)) * 1000) / 1000 : null;
      worth = one ? { ...one, tokens: String(w.tokens), times } : null;
    }
    items.push({
      key: `c${c.id}`, type: "commitment", kind: c.kind, vendor: c.vendor, item: c.item, client: c.client, note: c.note, source: c.source,
      ...summarise(charges), charges, commitment: { ...c, next_on, monthly: monthly(c) }, worth,
    });
  }
  const groups = new Map<string, ChargeRecord[]>();
  for (const ch of loose) {
    const id = `${ch.kind}|${ch.source}|${ch.vendor}|${ch.item}|${ch.client}`;
    groups.set(id, [...(groups.get(id) ?? []), ch]);
  }
  let n = 0;
  const looseItems: Item[] = [...groups.values()].map((charges) => {
    const ch = charges[0]!;
    return {
      key: `g${++n}`, type: "charges", kind: ch.kind, vendor: ch.vendor, item: ch.item, client: ch.client, note: charges.length === 1 ? ch.note : "",
      source: ch.source, ...summarise(charges), charges, commitment: null, worth: null,
    };
  });
  looseItems.sort((a, b) => Number(BigInt(b.gbp_minor ?? "0") - BigInt(a.gbp_minor ?? "0")) || a.vendor.localeCompare(b.vendor));
  items.push(...looseItems);

  const grouped = KINDS.map((kind) => {
    const list = items.filter((i) => i.kind === kind);
    return { kind, label: KIND_LABEL[kind], series: KIND_SERIES[kind], gbp_minor: String(list.reduce((s, i) => s + BigInt(i.gbp_minor ?? "0"), 0n)), items: list };
  }).filter((g) => g.items.length);

  // The plans' run rate: what the active ones cost each month, in pounds at the newest rate.
  const active = input.commitments.filter((c) => c.state === "active" && c.started_on <= today);
  let run = 0n;
  let runNoRate = 0;
  for (const c of active) {
    const g = gbpNow(monthly(c), rates);
    if (g === null) runNoRate++;
    else run += g;
  }
  const trials = input.commitments.filter((c) => c.state === "trial" && (c.ended_on === null || c.ended_on >= today))
    .map((c) => ({ vendor: c.vendor, item: c.item, minor: c.amount_minor, currency: c.currency, period: c.period }));
  const next = active.map((c) => ({ on: nextRenewal(c, today), vendor: c.vendor, item: c.item, minor: c.amount_minor, currency: c.currency }))
    .sort((a, b) => a.on.localeCompare(b.on))[0] ?? null;

  const inMonth = (d: string | null) => d !== null && d >= first && d <= last;
  const changes = {
    added: input.commitments.filter((c) => inMonth(c.started_on)).map((c) => ({ vendor: c.vendor, item: c.item, on: c.started_on, state: c.state })),
    ended: input.commitments.filter((c) => (c.state === "ended" || c.state === "cancelling") && inMonth(c.ended_on)).map((c) => ({ vendor: c.vendor, item: c.item, on: c.ended_on!, state: c.state })),
  };

  const sourceMap = new Map(input.sources.map((s) => [s.source, s]));
  const sources = [
    ...USAGE_SOURCES.map(({ source, name }) => ({ source, name, month_rows: sourceMap.get(source)?.month_rows ?? 0, last_day: sourceMap.get(source)?.last_day ?? null })),
    ...input.sources.filter((s) => !USAGE_SOURCES.some((u) => u.source === s.source)).map((s) => ({ ...s, name: s.source })),
  ];

  const months: string[] = [];
  for (let i = 2; i >= 0; i--) months.push(addMonths(month, -i));
  if (month < current) months.push(addMonths(month, 1));

  return {
    month,
    label: monthLabel(month, today),
    today,
    current_month: current,
    months,
    spent: { gbp_minor: String(spent), charges: input.charges.length, no_rate: noRate, no_rate_original: sumMoney(noRateOriginal) },
    by_kind,
    plans: { monthly_gbp_minor: active.length ? String(run) : null, active: active.length, no_rate: runNoRate, trials },
    next_renewal: next,
    changes,
    groups: grouped,
    usage: {
      billed: input.usage.filter((u) => u.billed),
      plan: planUsage,
      sources,
      plan_worth: sumMoney(planUsage.map((u) => ({ minor: u.value_minor, currency: u.currency }))),
    },
    fx: { ...input.fx, rates: input.rates },
    waste: input.waste,
    limits: input.limits,
  };
}
