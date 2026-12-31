// NAPAS participants from the public SePay directory (qr.sepay.vn/banks.json, Dec 2026).
// One row per BIN. Branch codes stay separate even when the display name is shared.
const participants = [
  ["422589", "CIMB"], ["458761", "HSBC"], ["796500", "DBSBank", "DBS"], ["801011", "Nonghyup", "NHBHN"],
  ["970400", "SaigonBank", "SGICB"], ["970403", "Sacombank", "STB"], ["970405", "Agribank", "VBA"],
  ["970406", "Vikki", "VikkiBank", "Đông Á Bank", "DOB"], ["970407", "Techcombank", "TCB"],
  ["970408", "GPBank", "GPB"], ["970409", "BacABank", "BAB"], ["970410", "StandardChartered", "SCVN"],
  ["970412", "PVcomBank", "PVCB"], ["970414", "OceanBank", "MBV"], ["970415", "VietinBank", "ICB"],
  ["970416", "ACB"], ["970418", "BIDV"], ["970419", "NCB"], ["970421", "VRB"], ["970422", "MBBank", "MB"],
  ["970423", "TPBank", "TPB"], ["970424", "ShinhanBank", "SHBVN"], ["970425", "ABBANK", "ABB"],
  ["970426", "MSB"], ["970427", "VietABank", "VAB"], ["970428", "NamABank", "NAB"], ["970429", "SCB"],
  ["970430", "PGBank", "PGB"], ["970431", "Eximbank", "EIB"], ["970432", "VPBank", "VPB"],
  ["970433", "VietBank"], ["970434", "IndovinaBank", "IVB"], ["970436", "Vietcombank", "VCB"],
  ["970437", "HDBank", "HDB"], ["970438", "BaoVietBank", "BVB"], ["970439", "PublicBank", "PBVN"],
  ["970440", "SeABank", "SEAB"], ["970441", "VIB"], ["970442", "HongLeong", "HLBVN"], ["970443", "SHB"],
  ["970444", "CBBank", "CBB", "VCBNeo"], ["970446", "CoopBank"], ["970448", "OCB"],
  ["970449", "LPBank", "LienVietPostBank", "LPB"], ["970452", "KienLongBank", "KLB"],
  ["970454", "BVBank", "VietCapitalBank", "VCCB"], ["970455", "IBKHN"], ["970456", "IBKHCM"],
  ["970457", "Woori", "WVN"], ["970458", "UnitedOverseas", "UOB"], ["970462", "KookminHN", "KBHN"],
  ["970463", "KookminHCM", "KBHCM"], ["971025", "MoMo"], ["971133", "PVcomBankPay", "PVCBP"],
] as const;

function key(name: string) {
  return name.toLowerCase().normalize("NFD").replaceAll("đ", "d").replace(/[^a-z0-9]/g, "").replace(/^nganhang/, "");
}

export const vietnamBanks = participants.map(([bin, name]) => ({ bin, name }));
const directory = new Map<string, string>();
for (const [bin, ...names] of participants) for (const name of names) directory.set(key(name), bin);

export function binOfGateway(name: unknown): string | null {
  return typeof name === "string" ? directory.get(key(name)) ?? null : null;
}
