"use client";
import { QRCode } from "../kibo-ui/qr-code";

export function QrCodeExample() {
  return <div className="flex items-center gap-5"><QRCode data="https://example.com/table/12" className="size-40 rounded-xl border bg-white p-3" /><p className="text-sm text-muted-foreground">Table 12. Scan to see the menu.</p></div>;
}
