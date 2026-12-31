// CRC-16/CCITT-FALSE (IBM-3740), non-reflected, xorout 0.
export function crc16CcittFalse(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

// This transfer profile uses ASCII only, so byte and character lengths coincide.
function tlv(tag: string, value: string) {
  if (!value.length || value.length > 99) throw new RangeError("Invalid EMV length");
  return tag + String(value.length).padStart(2, "0") + value;
}

export interface VietQrTransfer {
  bankBin: string;
  account: string;
  amountVnd: bigint;
  reference: string;
}

export function buildVietQr({ bankBin, account, amountVnd, reference }: VietQrTransfer): string {
  if (typeof bankBin !== "string" || !/^\d{6}$/.test(bankBin) ||
      typeof account !== "string" || !/^\d{1,19}$/.test(account) ||
      typeof amountVnd !== "bigint" || amountVnd <= 0n || amountVnd >= 10n ** 13n ||
      typeof reference !== "string" || !/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,24}$/.test(reference) ||
      reference !== reference.trim()) throw new RangeError("Invalid VietQR transfer");
  const beneficiary = tlv("00", bankBin) + tlv("01", account);
  const napas = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");
  const payload = "000201010212" + tlv("38", napas) + "5303704" + tlv("54", String(amountVnd))
    + "5802VN" + tlv("62", tlv("08", reference)) + "6304";
  return payload + crc16CcittFalse(payload);
}
