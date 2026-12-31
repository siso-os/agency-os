"use client";
import { PdfViewer } from "../pdf-viewer/pdf-viewer";

/** A one-page PDF made here, so the example needs no file. Give it the address of yours. */
function paper(lines: string[]) {
  const text = lines.map((line, i) => `BT /F1 ${i ? 13 : 24} Tf 64 ${760 - i * 34} Td (${line}) Tj ET`).join("\n");
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${text.length}>>\nstream\n${text}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let file = "%PDF-1.4\n"; const at = parts.map((part, i) => { const here = file.length; file += `${i + 1} 0 obj\n${part}\nendobj\n`; return here; }), end = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${at.map((one) => `${String(one).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${end}\n%%EOF`;
  return `data:application/pdf;base64,${btoa(file)}`;
}
const file = paper(["Order 1042", "Harbour Street Bakery", "24 rye loaves, 60 croissants, 2 celebration cakes", "Collect on Friday 18 December, before 07:30", "Paid by bank transfer"]);

export function PdfViewerExample() {
  return <PdfViewer file={file} />;
}
