// Vietnam 2025 two-tier administrative units and legacy-to-new address tidying.
// Sources:
//   - National Assembly Resolution 175/2024/QH15 (issued 2024-11-30, effective 2025-01-01):
//     upgraded Tỉnh Thừa Thiên Huế to centrally-governed Thành phố Huế (unmerged in 2025).
//   - National Assembly Resolution 202/2025/QH15 (issued 2025-06-12, legally effective 2025-06-12
//     per Art. 2(1), new provincial governments operational 2025-07-01 per Art. 2(2)): 63 -> 34 provinces/cities.
//   - Prime Minister Decision 19/2025/QĐ-TTg (issued 2025-06-30, effective 2025-07-01): official 2-digit province codes.
// Ward/commune lists are supplied by the caller via `WardTable` (never invented or copied from masked fixtures).

export interface LegalSource {
  readonly id: string;
  readonly issued: string;
  readonly effective: string;
  readonly until?: string;
}

export const ADMIN_2025_SOURCES = [
  {
    id: "Resolution 202/2025/QH15",
    issued: "2025-06-12",
    effective: "2025-06-12", // Art. 2(1) effective on adoption; Art. 2(2) operational 2025-07-01
  },
  {
    id: "Decision 19/2025/QĐ-TTg",
    issued: "2025-06-30",
    effective: "2025-07-01",
  },
  {
    id: "Resolution 175/2024/QH15",
    issued: "2024-11-30",
    effective: "2025-01-01",
  },
] as const satisfies readonly LegalSource[];

export const ADMIN_2025_SOURCE: LegalSource = ADMIN_2025_SOURCES[0];

export interface Province2025 {
  readonly code: string;
  readonly name: string;
  readonly kind: "city" | "province";
  /** Pre-1-Jul-2025 provincial units that form this unit (1 for unchanged, 2-3 for merged). */
  readonly mergedFrom: readonly string[];
  /** Official day this unit's status/code took effect (2025-01-01 for Huế city; 2025-07-01 operational for 34-unit table). */
  readonly effective: string;
}

export const PROVINCES_2025: readonly Province2025[] = [
  { code: "01", name: "Thành phố Hà Nội", kind: "city", mergedFrom: ["Thành phố Hà Nội"], effective: "2025-07-01" },
  { code: "04", name: "Tỉnh Cao Bằng", kind: "province", mergedFrom: ["Tỉnh Cao Bằng"], effective: "2025-07-01" },
  { code: "08", name: "Tỉnh Tuyên Quang", kind: "province", mergedFrom: ["Tỉnh Tuyên Quang", "Tỉnh Hà Giang"], effective: "2025-07-01" },
  { code: "11", name: "Tỉnh Điện Biên", kind: "province", mergedFrom: ["Tỉnh Điện Biên"], effective: "2025-07-01" },
  { code: "12", name: "Tỉnh Lai Châu", kind: "province", mergedFrom: ["Tỉnh Lai Châu"], effective: "2025-07-01" },
  { code: "14", name: "Tỉnh Sơn La", kind: "province", mergedFrom: ["Tỉnh Sơn La"], effective: "2025-07-01" },
  { code: "15", name: "Tỉnh Lào Cai", kind: "province", mergedFrom: ["Tỉnh Lào Cai", "Tỉnh Yên Bái"], effective: "2025-07-01" },
  { code: "19", name: "Tỉnh Thái Nguyên", kind: "province", mergedFrom: ["Tỉnh Thái Nguyên", "Tỉnh Bắc Kạn"], effective: "2025-07-01" },
  { code: "20", name: "Tỉnh Lạng Sơn", kind: "province", mergedFrom: ["Tỉnh Lạng Sơn"], effective: "2025-07-01" },
  { code: "22", name: "Tỉnh Quảng Ninh", kind: "province", mergedFrom: ["Tỉnh Quảng Ninh"], effective: "2025-07-01" },
  { code: "24", name: "Tỉnh Bắc Ninh", kind: "province", mergedFrom: ["Tỉnh Bắc Ninh", "Tỉnh Bắc Giang"], effective: "2025-07-01" },
  { code: "25", name: "Tỉnh Phú Thọ", kind: "province", mergedFrom: ["Tỉnh Phú Thọ", "Tỉnh Vĩnh Phúc", "Tỉnh Hòa Bình"], effective: "2025-07-01" },
  { code: "31", name: "Thành phố Hải Phòng", kind: "city", mergedFrom: ["Thành phố Hải Phòng", "Tỉnh Hải Dương"], effective: "2025-07-01" },
  { code: "33", name: "Tỉnh Hưng Yên", kind: "province", mergedFrom: ["Tỉnh Hưng Yên", "Tỉnh Thái Bình"], effective: "2025-07-01" },
  { code: "37", name: "Tỉnh Ninh Bình", kind: "province", mergedFrom: ["Tỉnh Ninh Bình", "Tỉnh Nam Định", "Tỉnh Hà Nam"], effective: "2025-07-01" },
  { code: "38", name: "Tỉnh Thanh Hóa", kind: "province", mergedFrom: ["Tỉnh Thanh Hóa"], effective: "2025-07-01" },
  { code: "40", name: "Tỉnh Nghệ An", kind: "province", mergedFrom: ["Tỉnh Nghệ An"], effective: "2025-07-01" },
  { code: "42", name: "Tỉnh Hà Tĩnh", kind: "province", mergedFrom: ["Tỉnh Hà Tĩnh"], effective: "2025-07-01" },
  { code: "44", name: "Tỉnh Quảng Trị", kind: "province", mergedFrom: ["Tỉnh Quảng Trị", "Tỉnh Quảng Bình"], effective: "2025-07-01" },
  { code: "46", name: "Thành phố Huế", kind: "city", mergedFrom: ["Tỉnh Thừa Thiên Huế"], effective: "2025-01-01" },
  { code: "48", name: "Thành phố Đà Nẵng", kind: "city", mergedFrom: ["Thành phố Đà Nẵng", "Tỉnh Quảng Nam"], effective: "2025-07-01" },
  { code: "51", name: "Tỉnh Quảng Ngãi", kind: "province", mergedFrom: ["Tỉnh Quảng Ngãi", "Tỉnh Kon Tum"], effective: "2025-07-01" },
  { code: "52", name: "Tỉnh Gia Lai", kind: "province", mergedFrom: ["Tỉnh Gia Lai", "Tỉnh Bình Định"], effective: "2025-07-01" },
  { code: "56", name: "Tỉnh Khánh Hòa", kind: "province", mergedFrom: ["Tỉnh Khánh Hòa", "Tỉnh Ninh Thuận"], effective: "2025-07-01" },
  { code: "66", name: "Tỉnh Đắk Lắk", kind: "province", mergedFrom: ["Tỉnh Đắk Lắk", "Tỉnh Phú Yên"], effective: "2025-07-01" },
  { code: "68", name: "Tỉnh Lâm Đồng", kind: "province", mergedFrom: ["Tỉnh Lâm Đồng", "Tỉnh Đắk Nông", "Tỉnh Bình Thuận"], effective: "2025-07-01" },
  { code: "75", name: "Tỉnh Đồng Nai", kind: "province", mergedFrom: ["Tỉnh Đồng Nai", "Tỉnh Bình Phước"], effective: "2025-07-01" },
  { code: "79", name: "Thành phố Hồ Chí Minh", kind: "city", mergedFrom: ["Thành phố Hồ Chí Minh", "Tỉnh Bình Dương", "Tỉnh Bà Rịa - Vũng Tàu"], effective: "2025-07-01" },
  { code: "80", name: "Tỉnh Tây Ninh", kind: "province", mergedFrom: ["Tỉnh Tây Ninh", "Tỉnh Long An"], effective: "2025-07-01" },
  { code: "82", name: "Tỉnh Đồng Tháp", kind: "province", mergedFrom: ["Tỉnh Đồng Tháp", "Tỉnh Tiền Giang"], effective: "2025-07-01" },
  { code: "86", name: "Tỉnh Vĩnh Long", kind: "province", mergedFrom: ["Tỉnh Vĩnh Long", "Tỉnh Bến Tre", "Tỉnh Trà Vinh"], effective: "2025-07-01" },
  { code: "91", name: "Tỉnh An Giang", kind: "province", mergedFrom: ["Tỉnh An Giang", "Tỉnh Kiên Giang"], effective: "2025-07-01" },
  { code: "92", name: "Thành phố Cần Thơ", kind: "city", mergedFrom: ["Thành phố Cần Thơ", "Tỉnh Hậu Giang", "Tỉnh Sóc Trăng"], effective: "2025-07-01" },
  { code: "96", name: "Tỉnh Cà Mau", kind: "province", mergedFrom: ["Tỉnh Cà Mau", "Tỉnh Bạc Liêu"], effective: "2025-07-01" },
];

export interface Ward2025 {
  readonly code: string;
  readonly name: string;
  readonly provinceCode: string;
}

export interface LegacyWardMapping {
  readonly oldProvince: string;
  readonly oldDistrict: string;
  readonly oldWard: string;
  readonly newWardCode: string;
  /** True when the legacy ward was split and this mapping is only a suggested default. */
  readonly suggested?: boolean;
}

export interface WardTable {
  readonly source: LegalSource;
  readonly wards: readonly Ward2025[];
  readonly legacyMappings: readonly LegacyWardMapping[];
}

export interface AddressInput {
  line?: string;
  ward?: string;
  district?: string;
  province?: string;
}

export interface CleanedAddress {
  province?: { code: string; name: string };
  previousProvince?: string;
  ward?: { code: string; name: string };
  line?: string;
  needsReview: boolean;
  reasons: string[];
  source: LegalSource;
}

export interface LegacyProvinceMapping {
  readonly legacyName: string;
  readonly normalizedLegacyKey: string;
  readonly province2025Code: string;
  readonly province2025Name: string;
  readonly kind: "city" | "province";
  readonly merged: boolean;
}

export interface NormalizedProvince2025 extends Province2025 {
  /** True when the caller passed a legacy name that was merged/renamed into this 2025 unit. */
  readonly wasMerged: boolean;
  readonly previousProvince?: string;
}

export type WardLookupStatus =
  | "ok"
  | "split_suggested"
  | "ambiguous"
  | "not_found"
  | "target_missing"
  | "unknown_province";

export interface WardLookupResult {
  readonly status: WardLookupStatus;
  readonly province?: Province2025;
  readonly ward?: Ward2025;
  readonly needsReview: boolean;
  readonly droppedDistrict?: string;
}

export interface TwoTierAddressResult extends CleanedAddress {
  readonly tier: "two_tier_2025";
  /** Legacy district name removed when converting a pre-2025 3-tier address to Vietnam's 2025 2-tier model. */
  readonly droppedDistrict?: string;
}

const PROVINCE_PREFIX = /^(?:thanh pho|tp\.?|tinh)\s+/;
const PROVINCE_SUFFIX = /\s+(?:city|province)$/;
const DISTRICT_PREFIX = /^(?:quan|q\.?|huyen|h\.?|thi xa|tx\.?|thanh pho|tp\.?)\s+/;
const WARD_PREFIX = /^(?:phuong|p\.?|xa|x\.?|thi tran|tt\.?|dac khu)\s+/;

/** Fold Vietnamese accents, lowercase, unify punctuation and whitespace. */
export function foldVnAdminName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replaceAll("Đ", "d")
    .toLowerCase()
    .replace(/[-–—_,./]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const provinceKey = (name: string) =>
  foldVnAdminName(name).replace(PROVINCE_PREFIX, "").replace(PROVINCE_SUFFIX, "").trim();
const districtKey = (name: string) => foldVnAdminName(name).replace(DISTRICT_PREFIX, "").trim();
const wardKey = (name: string) => foldVnAdminName(name).replace(WARD_PREFIX, "").trim();

const PROVINCE_ALIASES: Readonly<Record<string, string>> = {
  hcm: "ho chi minh",
  tphcm: "ho chi minh",
  "tp hcm": "ho chi minh",
  hcmc: "ho chi minh",
  "sai gon": "ho chi minh",
  saigon: "ho chi minh",
  hn: "ha noi",
  hanoi: "ha noi",
  hp: "hai phong",
  haiphong: "hai phong",
  danang: "da nang",
  ct: "can tho",
  cantho: "can tho",
  brvt: "ba ria vung tau",
  "br vt": "ba ria vung tau",
  "vung tau": "ba ria vung tau",
  hue: "thua thien hue",
  tthue: "thua thien hue",
  "tt hue": "thua thien hue",
  "dac lac": "dak lak",
  daclac: "dak lak",
  daklak: "dak lak",
  "dac nong": "dak nong",
  dacnong: "dak nong",
  daknong: "dak nong",
};

/** Official Decision 19/2025/QĐ-TTg 2-digit code -> 2025 province/municipality lookup map (34 entries). */
export const PROVINCES_2025_BY_CODE: ReadonlyMap<string, Province2025> = new Map(
  PROVINCES_2025.map((p) => [p.code, p]),
);

const BY_OLD_PROVINCE = new Map<string, Province2025>();
const LEGACY_MAPPINGS: LegacyProvinceMapping[] = [];

for (const province of PROVINCES_2025) {
  BY_OLD_PROVINCE.set(provinceKey(province.name), province);
  for (const oldName of province.mergedFrom) {
    const key = provinceKey(oldName);
    BY_OLD_PROVINCE.set(key, province);
    LEGACY_MAPPINGS.push({
      legacyName: oldName,
      normalizedLegacyKey: key,
      province2025Code: province.code,
      province2025Name: province.name,
      kind: province.kind,
      merged: province.mergedFrom.length > 1 || key !== provinceKey(province.name),
    });
  }
}

/** Accent-folded legacy 63-province name -> 2025 34-province/municipality lookup map. */
export const LEGACY_PROVINCE_TO_2025: ReadonlyMap<string, Province2025> = new Map(
  LEGACY_MAPPINGS.map((m) => [m.normalizedLegacyKey, PROVINCES_2025_BY_CODE.get(m.province2025Code)!]),
);

/** Deterministic list of all 63 pre-July-2025 provincial units and their 2025 destination unit. */
export function listLegacyProvinces2025(): readonly LegacyProvinceMapping[] {
  return LEGACY_MAPPINGS;
}

/** Look up the post-July-2025 province/city for either a current or pre-2025 province name (or 2-digit code). */
export function resolveProvince2025(input: string): Province2025 | undefined {
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (/^\d{2}$/.test(trimmed)) return PROVINCES_2025_BY_CODE.get(trimmed);
  const rawKey = provinceKey(trimmed);
  const alias = PROVINCE_ALIASES[rawKey];
  return BY_OLD_PROVINCE.get(rawKey) ?? (alias ? BY_OLD_PROVINCE.get(alias) : undefined);
}

/** Returns true if the resolved 2025 unit was formed by merging 2+ pre-2025 provinces. */
export function isMergedProvince2025(input: string): boolean {
  const province = resolveProvince2025(input);
  return province ? province.mergedFrom.length > 1 : false;
}

/** Normalize a current or legacy Vietnamese province input into its canonical 2025 unit with merge provenance. */
export function normalizeProvince2025(input: string): NormalizedProvince2025 | undefined {
  const province = resolveProvince2025(input);
  if (!province) return undefined;
  const trimmed = input.trim();
  if (/^\d{2}$/.test(trimmed)) {
    return { ...province, wasMerged: false };
  }
  const rawKey = provinceKey(trimmed);
  const canonicalKey = provinceKey(province.name);
  const resolvedInputKey = PROVINCE_ALIASES[rawKey] ?? rawKey;
  const wasMerged = rawKey !== canonicalKey && resolvedInputKey !== canonicalKey;
  return {
    ...province,
    wasMerged,
    ...(wasMerged ? { previousProvince: trimmed } : {}),
  };
}

/** Deterministic two-tier province -> commune/ward lookup against a caller-supplied `WardTable`. */
export function lookupWard2025(
  provinceInput: string,
  wardInput: string,
  wardTable: WardTable,
  oldDistrict?: string,
): WardLookupResult {
  const province = resolveProvince2025(provinceInput);
  if (!province) return { status: "unknown_province", needsReview: true };
  const rawWard = typeof wardInput === "string" ? wardInput.trim() : "";
  if (!rawWard) return { status: "not_found", province, needsReview: true };

  const wKey = wardKey(rawWard);
  const rawDistrict = typeof oldDistrict === "string" ? oldDistrict.trim() : "";
  const dKey = rawDistrict ? districtKey(rawDistrict) : "";
  const wardByCode = new Map(wardTable.wards.map((w) => [w.code, w]));

  if (dKey) {
    const hits = wardTable.legacyMappings.filter(
      (m) =>
        resolveProvince2025(m.oldProvince)?.code === province.code &&
        districtKey(m.oldDistrict) === dKey &&
        wardKey(m.oldWard) === wKey,
    );
    if (hits.length === 1) {
      const hit = hits[0]!;
      const target = wardByCode.get(hit.newWardCode);
      if (target && target.provinceCode === province.code) {
        return {
          status: hit.suggested ? "split_suggested" : "ok",
          province,
          ward: target,
          needsReview: Boolean(hit.suggested),
          droppedDistrict: rawDistrict,
        };
      }
      return { status: "target_missing", province, needsReview: true, droppedDistrict: rawDistrict };
    }
    if (hits.length > 1) {
      return { status: "ambiguous", province, needsReview: true, droppedDistrict: rawDistrict };
    }
    return { status: "not_found", province, needsReview: true, droppedDistrict: rawDistrict };
  }

  const hits = wardTable.wards.filter((w) => w.provinceCode === province.code && wardKey(w.name) === wKey);
  if (hits.length === 1) {
    return { status: "ok", province, ward: hits[0]!, needsReview: false };
  }
  if (hits.length > 1) {
    return { status: "ambiguous", province, needsReview: true };
  }
  return { status: "not_found", province, needsReview: true };
}

/** Tidy a legacy (3-tier) or current (2-tier) Vietnamese address against Resolution 202/2025/QH15. */
export function tidyLegacyAddress(input: AddressInput, wardTable?: WardTable): CleanedAddress {
  const reasons: string[] = [];
  let needsReview = false;
  const cleanedLine = input.line?.replace(/\s+/g, " ").trim() || undefined;
  const rawProvince = input.province?.trim();
  if (!rawProvince) {
    return {
      ...(cleanedLine ? { line: cleanedLine } : {}),
      needsReview: true,
      reasons: ["missing_province"],
      source: ADMIN_2025_SOURCE,
    };
  }

  const normalized = normalizeProvince2025(rawProvince);
  if (!normalized) {
    return {
      ...(cleanedLine ? { line: cleanedLine } : {}),
      needsReview: true,
      reasons: ["unknown_province"],
      source: ADMIN_2025_SOURCE,
    };
  }

  if (normalized.wasMerged) reasons.push("province_merged");

  let ward: { code: string; name: string } | undefined;
  const rawWard = input.ward?.trim();
  const rawDistrict = input.district?.trim();

  if (rawWard) {
    if (!wardTable) {
      needsReview = true;
      reasons.push("ward_table_not_loaded");
    } else {
      const looked = lookupWard2025(rawProvince, rawWard, wardTable, rawDistrict);
      if (looked.ward) {
        ward = { code: looked.ward.code, name: looked.ward.name };
      }
      if (looked.status === "split_suggested") {
        needsReview = true;
        reasons.push("ward_split_suggested");
      } else if (looked.status === "target_missing") {
        needsReview = true;
        reasons.push("ward_target_missing");
      } else if (looked.status === "ambiguous") {
        needsReview = true;
        reasons.push("ward_ambiguous");
      } else if (looked.status === "not_found") {
        needsReview = true;
        reasons.push("ward_not_found");
      }
    }
  }

  return {
    province: { code: normalized.code, name: normalized.name },
    ...(normalized.wasMerged ? { previousProvince: rawProvince } : {}),
    ...(ward ? { ward } : {}),
    ...(cleanedLine ? { line: cleanedLine } : {}),
    needsReview,
    reasons,
    source: ADMIN_2025_SOURCE,
  };
}

/** Normalize an address strictly into Vietnam's 2025 two-tier (province -> commune/ward) structure, recording any dropped legacy district. */
export function normalizeTwoTierAddress(input: AddressInput, wardTable?: WardTable): TwoTierAddressResult {
  const cleaned = tidyLegacyAddress(input, wardTable);
  const droppedDistrict = input.district?.trim() || undefined;
  return {
    ...cleaned,
    tier: "two_tier_2025",
    ...(droppedDistrict ? { droppedDistrict } : {}),
  };
}
