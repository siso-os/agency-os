// origin: siso build (directory rows from public SePay/NAPAS list qr.sepay.vn/banks.json, Dec 2026).
// Single resolver turning Vietnamese bank names, short names, SWIFT/BIC codes, or 6-digit NAPAS BINs
// into the 6-digit BIN used by VietQR across papers, screens, pay pages, settings, and exports.

export interface VnBankEntry {
  readonly bin: string
  readonly name: string
}

/** One row per NAPAS BIN: [bin, canonicalName, aliasesAndSwift...]. Keep IBK branches separate. */
const PARTICIPANTS: readonly (readonly [string, string, ...string[]])[] = [
  ['422589', 'CIMB', 'CIMB Bank', 'CIBBVNVN'],
  ['458761', 'HSBC', 'HSBC Vietnam', 'HSBCVNVX'],
  ['796500', 'DBSBank', 'DBS', 'DBS Bank'],
  ['801011', 'Nonghyup', 'NHBHN', 'Nonghyup Bank'],
  ['970400', 'SaigonBank', 'SGICB', 'SGB', 'Saigon Bank', 'Sài Gòn Công Thương', 'Saigonbank', 'SBITVNVX'],
  ['970403', 'Sacombank', 'STB', 'Sài Gòn Thương Tín', 'Saigon Thuong Tin', 'SGTTVNVX'],
  ['970405', 'Agribank', 'VBA', 'Nông nghiệp và Phát triển Nông thôn', 'Nông nghiệp và Phát triển Nông thôn Việt Nam', 'Nông nghiệp', 'Vietnam Bank for Agriculture and Rural Development', 'VBAAVNVX'],
  ['970406', 'Vikki', 'VikkiBank', 'Vikki Bank', 'DOB', 'DAB', 'EAB', 'EACBVNVX'],
  ['970407', 'Techcombank', 'TCB', 'Kỹ Thương', 'Kỹ Thương Việt Nam', 'Vietnam Technological and Commercial', 'VTCBVNVX', 'TCBVNVX'],
  ['970408', 'GPBank', 'GPB', 'Dầu khí Toàn cầu', 'Global Petro', 'GBNKVNVX'],
  ['970409', 'BacABank', 'BAB', 'Bắc Á', 'Bac A', 'Bac A Bank', 'NASCVNVX'],
  ['970410', 'StandardChartered', 'SCVN', 'Standard Chartered', 'SCBLVNVX'],
  ['970412', 'PVcomBank', 'PVCB', 'Đại Chúng', 'Đại Chúng Việt Nam', 'WBVNVNVX'],
  ['970414', 'OceanBank', 'MBV', 'Ocean Bank', 'Đại Dương', 'Việt Nam Hiện Đại'],
  ['970415', 'VietinBank', 'ICB', 'CTG', 'Công Thương', 'Công Thương Việt Nam', 'Vietnam Joint Stock Commercial Bank for Industry and Trade', 'ICBVVNVX'],
  ['970416', 'ACB', 'Á Châu', 'A Chau', 'Asia Commercial', 'Asia Commercial Joint Stock Bank', 'ASCBVNVX'],
  ['970418', 'BIDV', 'Đầu tư và Phát triển', 'Đầu tư và Phát triển Việt Nam', 'Investment and Development of Vietnam', 'BIDVVNVX'],
  ['970419', 'NCB', 'Quốc Dân', 'Navibank', 'NVB', 'National Citizen', 'NVBAVNVX'],
  ['970421', 'VRB', 'Việt - Nga', 'Viet Nga', 'Vietnam-Russia', 'VRBAVNVX'],
  ['970422', 'MBBank', 'MB', 'MB Bank', 'Quân Đội', 'Quan Doi', 'Military Bank', 'Military Commercial', 'MSCBVNVX'],
  ['970423', 'TPBank', 'TPB', 'Tiên Phong', 'Tien Phong', 'TPBVVNVX'],
  ['970424', 'ShinhanBank', 'SHBVN', 'Shinhan', 'Shinhan Bank', 'SHBKVNVX'],
  ['970425', 'ABBANK', 'ABB', 'ABBank', 'An Bình', 'An Binh', 'ABBKVNVX'],
  ['970426', 'MSB', 'Hàng Hải', 'Hang Hai', 'Hàng Hải Việt Nam', 'Maritime Bank', 'MaritimeBank', 'MCOBVNVX'],
  ['970427', 'VietABank', 'VAB', 'Việt Á', 'Viet A', 'Viet A Bank', 'Vietnam-Asia', 'VNACVNVX'],
  ['970428', 'NamABank', 'NAB', 'Nam Á', 'Nam A', 'Nam A Bank', 'NAMAVNVX'],
  ['970429', 'SCB', 'Sài Gòn', 'Saigon Commercial', 'Saigon Commercial Bank'],
  ['970430', 'PGBank', 'PGB', 'PG Bank', 'Xăng dầu Petrolimex', 'Petrolimex', 'Thịnh vượng và Phát triển', 'PGBLVNVX'],
  ['970431', 'Eximbank', 'EIB', 'Xuất Nhập Khẩu', 'Xuất Nhập Khẩu Việt Nam', 'Export Import', 'EBVIVNVX'],
  ['970432', 'VPBank', 'VPB', 'Việt Nam Thịnh Vượng', 'Thịnh Vượng', 'Vietnam Prosperity', 'VPBKVNVX'],
  ['970433', 'VietBank', 'VBB', 'Việt Nam Thương Tín', 'Vietnam Thuong Tin', 'VNTTVNVX'],
  ['970434', 'IndovinaBank', 'IVB', 'Indovina', 'Indovina Bank', 'IABBVNVX'],
  ['970436', 'Vietcombank', 'VCB', 'Ngoại Thương', 'Ngoại Thương Việt Nam', 'Foreign Trade of Vietnam', 'BFTVVNVX'],
  ['970437', 'HDBank', 'HDB', 'Phát triển TP.HCM', 'Phát triển Thành phố Hồ Chí Minh', 'Ho Chi Minh City Development', 'HDBCVNVX'],
  ['970438', 'BaoVietBank', 'BVB', 'Bảo Việt', 'Bao Viet', 'Bao Viet Bank', 'BVBVVNVX'],
  ['970439', 'PublicBank', 'PBVN', 'Public Bank', 'Public Bank Vietnam', 'VIDPVNV5'],
  ['970440', 'SeABank', 'SSB', 'SEAB', 'Đông Nam Á', 'Dong Nam A', 'Southeast Asia', 'SEAVVNVX'],
  ['970441', 'VIB', 'Quốc Tế', 'Quốc Tế Việt Nam', 'Vietnam International', 'VNIBVNVX'],
  ['970442', 'HongLeong', 'HLBVN', 'Hong Leong', 'Hong Leong Bank', 'HLBBVNVX'],
  ['970443', 'SHB', 'Sài Gòn - Hà Nội', 'Sai Gon Ha Noi', 'SHBAVNVX'],
  ['970444', 'CBBank', 'CBB', 'VCBNeo', 'CB Bank', 'Xây Dựng'],
  ['970446', 'CoopBank', 'Co-opBank', 'Co-op Bank', 'Hợp tác xã Việt Nam', 'Hợp tác xã'],
  ['970448', 'OCB', 'Phương Đông', 'Phuong Dong', 'Orient Commercial', 'ORCOVNVX'],
  ['970449', 'LPBank', 'LPB', 'LienVietPostBank', 'Lộc Phát', 'Lộc Phát Việt Nam', 'Bưu điện Liên Việt', 'LVBKVNVX'],
  ['970452', 'KienLongBank', 'KLB', 'Kiên Long', 'Kien Long', 'Kien Long Bank', 'KLBKVNVX'],
  ['970454', 'BVBank', 'VietCapitalBank', 'VCCB', 'Bản Việt', 'Ban Viet', 'Viet Capital', 'Viet Capital Bank', 'VCBCVNVX'],
  ['970455', 'IBKHN', 'IBK Hà Nội', 'IBK Hanoi', 'IBK HN'],
  ['970456', 'IBKHCM', 'IBK TP.HCM', 'IBK HCM', 'IBK Ho Chi Minh'],
  ['970457', 'Woori', 'WVN', 'Woori Bank', 'Woori Vietnam', 'HVBKVNVX'],
  ['970458', 'UnitedOverseas', 'UOB', 'UOB Vietnam', 'United Overseas Bank', 'UOVBVNVX'],
  ['970462', 'KookminHN', 'KBHN', 'Kookmin Hà Nội', 'Kookmin Hanoi', 'Kookmin HN'],
  ['970463', 'KookminHCM', 'KBHCM', 'Kookmin TP.HCM', 'Kookmin HCM', 'Kookmin Ho Chi Minh'],
  ['971025', 'MoMo', 'Momo'],
  ['971133', 'PVcomBankPay', 'PVCBP'],
] as const

export const vietnamBankList: readonly VnBankEntry[] = PARTICIPANTS.map(([bin, name]) => ({ bin, name }))

function bankKey(raw: string): string {
  const spaced = raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  const stripped = spaced
    .replace(/^(ngan hang|nh)\s+/, '')
    .replace(/^(tmcp|thuong mai co phan|tnhh mtv|tnhh|lien doanh|hop tac xa|joint stock commercial bank for|vietnam joint stock commercial bank for|commercial joint stock bank for)\s+/, '')
    .replace(/\s+(viet nam|vietnam|vn|jsc|ltd|limited|co ltd)$/, '')
    .replace(/\s+(commercial joint stock bank|joint stock commercial bank|bank limited|bank)$/, '')
  const compact = stripped.replace(/\s+/g, '')
  return compact || spaced.replace(/\s+/g, '')
}

const BY_KEY = new Map<string, string>()
const BY_SWIFT = new Map<string, string>()
const NAME_BY_BIN = new Map<string, string>()

for (const [bin, name, ...aliases] of PARTICIPANTS) {
  NAME_BY_BIN.set(bin, name)
  for (const label of [name, ...aliases]) {
    if (/^[A-Z0-9]{8}$/.test(label)) BY_SWIFT.set(label, bin)
    BY_KEY.set(bankKey(label), bin)
    const plain = label
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replaceAll('đ', 'd')
      .replaceAll('Đ', 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
    if (plain) BY_KEY.set(plain, bin)
  }
}

/**
 * Resolve a Vietnamese bank name, short name, SWIFT/BIC (8 or 11 chars), or 6-digit NAPAS BIN
 * to its 6-digit NAPAS BIN. Returns `null` when empty, ambiguous (e.g. "IBK"), or unknown.
 */
export function vnBankBin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const compact = trimmed.replace(/\s+/g, '')
  if (/^\d{6}$/.test(compact)) return compact
  const upper = compact.toUpperCase()
  if (/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(upper)) {
    const swift = BY_SWIFT.get(upper.slice(0, 8))
    if (swift) return swift
  }
  const plain = trimmed
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
  return BY_KEY.get(bankKey(trimmed)) ?? BY_KEY.get(plain) ?? null
}

/** Canonical short bank name (e.g. "Vietcombank") for a known Vietnamese BIN, name, short name, or SWIFT. */
export function vnBankName(raw: unknown): string | null {
  const bin = vnBankBin(raw)
  return bin ? (NAME_BY_BIN.get(bin) ?? null) : null
}
