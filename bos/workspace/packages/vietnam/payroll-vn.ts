// Vietnam statutory social insurance (BHXH/BHYT/BHTN) and personal income tax (PIT/TNCN) for a pay run.
// Every rate, cap, deduction and bracket carries its official legal source, issue date and effective date.
// All VND arithmetic uses exact BigInt whole dong (half away from zero).
// Off by default until an accountant signs off on the tenant's statutory rates and wage region.
import type { LegalSource } from "./admin-vn.ts";
import { calendarDay } from "./vat-vn.ts";

export type WageRegion = 1 | 2 | 3 | 4;

export interface ShUiRateTable {
  readonly source: LegalSource;
  /** Distinct statutory authorities for BHXH, BHTNLĐ-BNN (0.5% OA&D), BHYT and BHTN. */
  readonly componentSources: {
    readonly bhxh: LegalSource;
    readonly oad: LegalSource;
    readonly bhyt: LegalSource;
    readonly bhtn: LegalSource;
  };
  readonly employee: { readonly bhxhBps: bigint; readonly bhytBps: bigint; readonly bhtnBps: bigint };
  /** Employer BHXH (1700 bps = 14% retirement + 3% sickness/maternity) + 50 bps BHTNLĐ-BNN = 1750 bps. */
  readonly employer: { readonly bhxhBps: bigint; readonly bhytBps: bigint; readonly bhtnBps: bigint };
}

export const SHUI_RATE_TABLES: readonly ShUiRateTable[] = [
  {
    source: { id: "Law 41/2024/QH15", issued: "2024-06-29", effective: "2025-07-01", until: "2025-12-31" },
    componentSources: {
      bhxh: { id: "Law 41/2024/QH15", issued: "2024-06-29", effective: "2025-07-01" },
      oad: { id: "Decree 58/2020/NĐ-CP", issued: "2020-05-27", effective: "2020-07-15" },
      bhyt: { id: "Decree 188/2025/NĐ-CP", issued: "2025-07-01", effective: "2025-07-01" },
      bhtn: { id: "Law 38/2013/QH13", issued: "2013-11-16", effective: "2015-01-01", until: "2025-12-31" },
    },
    employee: { bhxhBps: 800n, bhytBps: 150n, bhtnBps: 100n },
    employer: { bhxhBps: 1750n, bhytBps: 300n, bhtnBps: 100n },
  },
  {
    source: { id: "Law 41/2024/QH15", issued: "2024-06-29", effective: "2026-01-01" },
    componentSources: {
      bhxh: { id: "Law 41/2024/QH15", issued: "2024-06-29", effective: "2025-07-01" },
      oad: { id: "Decree 58/2020/NĐ-CP", issued: "2020-05-27", effective: "2020-07-15" },
      bhyt: { id: "Decree 188/2025/NĐ-CP", issued: "2025-07-01", effective: "2025-07-01" },
      bhtn: { id: "Law 74/2025/QH15 & Decree 374/2025/NĐ-CP", issued: "2025-12-31", effective: "2026-01-01" },
    },
    employee: { bhxhBps: 800n, bhytBps: 150n, bhtnBps: 100n },
    employer: { bhxhBps: 1750n, bhytBps: 300n, bhtnBps: 100n },
  },
];

export interface ReferenceLevelTable {
  readonly source: LegalSource;
  readonly monthlyVnd: bigint;
}

export const REFERENCE_LEVEL_TABLES: readonly ReferenceLevelTable[] = [
  {
    source: { id: "Decree 73/2024/NĐ-CP", issued: "2024-06-30", effective: "2024-07-01", until: "2026-06-30" },
    monthlyVnd: 2_340_000n,
  },
  {
    source: { id: "Decree 161/2026/NĐ-CP", issued: "2026-05-15", effective: "2026-07-01" },
    monthlyVnd: 2_530_000n,
  },
];

export interface RegionalMinWageTable {
  readonly source: LegalSource;
  readonly monthlyVnd: Readonly<Record<WageRegion, bigint>>;
}

export const REGIONAL_MIN_WAGE_TABLES: readonly RegionalMinWageTable[] = [
  {
    source: { id: "Decree 74/2024/NĐ-CP", issued: "2024-06-30", effective: "2024-07-01", until: "2025-12-31" },
    monthlyVnd: { 1: 4_960_000n, 2: 4_410_000n, 3: 3_860_000n, 4: 3_450_000n },
  },
  {
    source: { id: "Decree 293/2025/NĐ-CP", issued: "2025-11-10", effective: "2026-01-01", until: "2026-12-31" },
    monthlyVnd: { 1: 5_310_000n, 2: 4_730_000n, 3: 4_140_000n, 4: 3_700_000n },
  },
  {
    source: { id: "Decree 399/2026/NĐ-CP", issued: "2026-11-02", effective: "2027-01-01" },
    monthlyVnd: { 1: 5_700_000n, 2: 5_080_000n, 3: 4_450_000n, 4: 4_040_000n },
  },
];

export interface PitBracket {
  /** Inclusive upper bound in VND, or null for the top open bracket. */
  readonly upToVnd: bigint | null;
  readonly rateBps: bigint;
}

export interface PitTable {
  /** Family deduction authority (Resolution 954/2020 or Resolution 110/2025). */
  readonly source: LegalSource;
  /** Progressive tax bracket authority (Law 04/2007 Art. 22 or Law 109/2025 Art. 9). */
  readonly bracketSource: LegalSource;
  readonly personalDeductionVnd: bigint;
  readonly dependentDeductionVnd: bigint;
  readonly brackets: readonly PitBracket[];
}

export const PIT_TABLES: readonly PitTable[] = [
  {
    source: { id: "Resolution 954/2020/UBTVQH14", issued: "2020-06-02", effective: "2020-07-01", until: "2025-12-31" },
    bracketSource: { id: "Law 04/2007/QH12", issued: "2007-11-21", effective: "2009-01-01", until: "2025-12-31" },
    personalDeductionVnd: 11_000_000n,
    dependentDeductionVnd: 4_400_000n,
    brackets: [
      { upToVnd: 5_000_000n, rateBps: 500n },
      { upToVnd: 10_000_000n, rateBps: 1000n },
      { upToVnd: 18_000_000n, rateBps: 1500n },
      { upToVnd: 32_000_000n, rateBps: 2000n },
      { upToVnd: 52_000_000n, rateBps: 2500n },
      { upToVnd: 80_000_000n, rateBps: 3000n },
      { upToVnd: null, rateBps: 3500n },
    ],
  },
  {
    source: { id: "Resolution 110/2025/UBTVQH15", issued: "2025-10-17", effective: "2026-01-01" },
    // Law 109/2025/QH15 passed 2025-12-10; general effective 2026-07-01, Art. 9 5-bracket schedule applies from tax period 2026 (2026-01-01).
    bracketSource: { id: "Law 109/2025/QH15", issued: "2025-12-10", effective: "2026-01-01" },
    personalDeductionVnd: 15_500_000n,
    dependentDeductionVnd: 6_200_000n,
    brackets: [
      { upToVnd: 10_000_000n, rateBps: 500n },
      { upToVnd: 30_000_000n, rateBps: 1000n },
      { upToVnd: 60_000_000n, rateBps: 2000n },
      { upToVnd: 100_000_000n, rateBps: 3000n },
      { upToVnd: null, rateBps: 3500n },
    ],
  },
];

export const PAYROLL_SOURCES: readonly LegalSource[] = [
  ...SHUI_RATE_TABLES.flatMap((t) => [
    t.componentSources.bhxh,
    t.componentSources.oad,
    t.componentSources.bhyt,
    t.componentSources.bhtn,
  ]),
  ...REFERENCE_LEVEL_TABLES.map((t) => t.source),
  ...REGIONAL_MIN_WAGE_TABLES.map((t) => t.source),
  ...PIT_TABLES.flatMap((t) => [t.source, t.bracketSource]),
].filter((src, idx, list) => list.findIndex((other) => other.id === src.id && other.effective === src.effective) === idx);

function pickTable<T extends { source: LegalSource }>(tables: readonly T[], payDate: string, label: string): T {
  const day = calendarDay(payDate);
  let hit: T | undefined;
  for (const row of tables) {
    if (row.source.effective <= day && (!row.source.until || day <= row.source.until)) {
      hit = row;
    }
  }
  if (!hit) throw new RangeError(`No statutory ${label} table in force on ${day}`);
  return hit;
}

function mulBps(amount: bigint, bps: bigint): bigint {
  const scaled = amount * bps;
  return (scaled + (scaled < 0n ? -5000n : 5000n)) / 10_000n;
}

export function progressivePitVnd(taxableVnd: bigint, brackets: readonly PitBracket[]): bigint {
  if (taxableVnd <= 0n) return 0n;
  let taxScaled = 0n;
  let lower = 0n;
  for (const bracket of brackets) {
    if (taxableVnd <= lower) break;
    const upper = bracket.upToVnd === null ? taxableVnd : bracket.upToVnd < taxableVnd ? bracket.upToVnd : taxableVnd;
    taxScaled += (upper - lower) * bracket.rateBps;
    lower = upper;
  }
  return (taxScaled + 5000n) / 10_000n;
}

export interface PayrollCalcInput {
  payDate: string;
  region: WageRegion;
  grossVnd: bigint;
  /** Salary basis for compulsory insurance (defaults to grossVnd). */
  insuredSalaryVnd?: bigint;
  /** Optional tax-exempt allowances subtracted before PIT (e.g., statutory lunch/uniform caps). */
  nonTaxableAllowanceVnd?: bigint;
  dependents: number;
  /** Foreign employees under work permit are exempt from BHTN (1%). */
  isForeign?: boolean;
}

export interface PayrollCalcResult {
  payDate: string;
  region: WageRegion;
  grossVnd: bigint;
  bhxhBhytCapVnd: bigint;
  bhtnCapVnd: bigint;
  employee: { bhxhVnd: bigint; bhytVnd: bigint; bhtnVnd: bigint; totalVnd: bigint };
  employer: { bhxhVnd: bigint; bhytVnd: bigint; bhtnVnd: bigint; totalVnd: bigint };
  personalDeductionVnd: bigint;
  dependentDeductionVnd: bigint;
  taxableIncomeVnd: bigint;
  pitVnd: bigint;
  netPayVnd: bigint;
  sources: readonly LegalSource[];
}

export function calculateVietnamPayroll(input: PayrollCalcInput): PayrollCalcResult {
  const payDate = calendarDay(input.payDate);
  if (typeof input.grossVnd !== "bigint" || input.grossVnd < 0n) throw new RangeError("Expected non-negative gross VND");
  if (!Number.isInteger(input.dependents) || input.dependents < 0 || input.dependents > 30) {
    throw new RangeError("Invalid dependent count");
  }
  const insuredSalary = input.insuredSalaryVnd ?? input.grossVnd;
  const nonTaxable = input.nonTaxableAllowanceVnd ?? 0n;
  if (insuredSalary < 0n || nonTaxable < 0n || nonTaxable > input.grossVnd) {
    throw new RangeError("Invalid insured salary or non-taxable allowance");
  }

  const shui = pickTable(SHUI_RATE_TABLES, payDate, "SHUI rate");
  const ref = pickTable(REFERENCE_LEVEL_TABLES, payDate, "reference level");
  const minWage = pickTable(REGIONAL_MIN_WAGE_TABLES, payDate, "regional minimum wage");
  const pit = pickTable(PIT_TABLES, payDate, "PIT");

  const bhxhBhytCapVnd = ref.monthlyVnd * 20n;
  const bhtnCapVnd = minWage.monthlyVnd[input.region] * 20n;
  const bhxhBhytBase = insuredSalary < bhxhBhytCapVnd ? insuredSalary : bhxhBhytCapVnd;
  const bhtnBase = insuredSalary < bhtnCapVnd ? insuredSalary : bhtnCapVnd;

  const empBhxh = mulBps(bhxhBhytBase, shui.employee.bhxhBps);
  const empBhyt = mulBps(bhxhBhytBase, shui.employee.bhytBps);
  const empBhtn = input.isForeign ? 0n : mulBps(bhtnBase, shui.employee.bhtnBps);
  const empTotal = empBhxh + empBhyt + empBhtn;

  const erBhxh = mulBps(bhxhBhytBase, shui.employer.bhxhBps);
  const erBhyt = mulBps(bhxhBhytBase, shui.employer.bhytBps);
  const erBhtn = input.isForeign ? 0n : mulBps(bhtnBase, shui.employer.bhtnBps);
  const erTotal = erBhxh + erBhyt + erBhtn;

  const dependentDeductionVnd = pit.dependentDeductionVnd * BigInt(input.dependents);
  const rawTaxable = input.grossVnd - nonTaxable - empTotal - pit.personalDeductionVnd - dependentDeductionVnd;
  const taxableIncomeVnd = rawTaxable > 0n ? rawTaxable : 0n;
  const pitVnd = progressivePitVnd(taxableIncomeVnd, pit.brackets);
  const netPayVnd = input.grossVnd - empTotal - pitVnd;

  return {
    payDate,
    region: input.region,
    grossVnd: input.grossVnd,
    bhxhBhytCapVnd,
    bhtnCapVnd,
    employee: { bhxhVnd: empBhxh, bhytVnd: empBhyt, bhtnVnd: empBhtn, totalVnd: empTotal },
    employer: { bhxhVnd: erBhxh, bhytVnd: erBhyt, bhtnVnd: erBhtn, totalVnd: erTotal },
    personalDeductionVnd: pit.personalDeductionVnd,
    dependentDeductionVnd,
    taxableIncomeVnd,
    pitVnd,
    netPayVnd,
    sources: [
      shui.componentSources.bhxh,
      shui.componentSources.oad,
      shui.componentSources.bhyt,
      shui.componentSources.bhtn,
      ref.source,
      minWage.source,
      pit.source,
      pit.bracketSource,
    ],
  };
}

/** Format a batch of calculated payslips as a CSV string for statutory filing/review. */
export function payrollCsv(rows: readonly (PayrollCalcResult & { employeeCode: string })[]): string {
  const header = "employee_code,pay_date,region,gross_vnd,emp_bhxh_vnd,emp_bhyt_vnd,emp_bhtn_vnd,emp_shui_total_vnd,er_shui_total_vnd,taxable_income_vnd,pit_vnd,net_pay_vnd";
  const body = rows.map((r) => [
    r.employeeCode.replaceAll(",", " "),
    r.payDate,
    r.region,
    r.grossVnd,
    r.employee.bhxhVnd,
    r.employee.bhytVnd,
    r.employee.bhtnVnd,
    r.employee.totalVnd,
    r.employer.totalVnd,
    r.taxableIncomeVnd,
    r.pitVnd,
    r.netPayVnd,
  ].join(","));
  return [header, ...body].join("\n");
}
