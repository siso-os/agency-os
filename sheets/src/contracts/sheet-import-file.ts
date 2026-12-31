// Reading an uploaded CSV or Excel file into an import. Where it came from: PROVENANCE.md.
import * as XLSX from "xlsx";
import { matrixImportTable, SHEET_IMPORT_MAX_BYTES, SHEET_IMPORT_MAX_ROWS, SHEET_IMPORT_MAX_CELLS, sheetImportDataSchema, type SheetImportData } from "./sheet-import.ts";

export function parseSheetImportFile(bytes: ArrayBuffer | Uint8Array, name: string, source: "csv" | "excel" | "google"): SheetImportData {
  if (bytes.byteLength > SHEET_IMPORT_MAX_BYTES) throw new Error("Import exceeds 20 MB. Split it into smaller files.");
  // Bound ZIP expansion before SheetJS inflates an XLSX (compressed upload size alone is unsafe).
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data[0] === 0x50 && data[1] === 0x4b) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let expanded = 0; let entries = 0;
    for (let i = 0; i + 46 <= data.length; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;
      entries++;
      const size = view.getUint32(i + 24, true);
      if (size === 0xffffffff) throw new Error("ZIP64 spreadsheets are not supported. Export a smaller workbook.");
      expanded += size;
      if (expanded > 80 * 1024 * 1024 || entries > 5000) throw new Error("Spreadsheet expands beyond the import limit. Export a smaller workbook.");
      i += 45 + view.getUint16(i + 28, true) + view.getUint16(i + 30, true) + view.getUint16(i + 32, true);
    }
    if (!entries) throw new Error("This spreadsheet archive is invalid.");
  } else if (source === "google" || /\.xlsx$/i.test(name)) throw new Error("Choose a valid .xlsx workbook.");
  const workbook = XLSX.read(bytes, { type: "array", cellDates: true, raw: source === "csv", sheetRows: SHEET_IMPORT_MAX_ROWS + 2, cellHTML: false, cellStyles: false, bookVBA: false });
  if (!workbook.SheetNames.length || workbook.SheetNames.length > 100) throw new Error("Choose a workbook with 1–100 worksheets.");
  let cells = 0;
  const tables = workbook.SheetNames.map((sheetName, i) => {
    const sheet = workbook.Sheets[sheetName]!;
    const range = XLSX.utils.decode_range(sheet["!fullref"] ?? sheet["!ref"] ?? "A1");
    if (range.e.r - range.s.r > SHEET_IMPORT_MAX_ROWS) throw new Error("Import exceeds 50,000 rows. Split it into smaller files.");
    if (range.e.c - range.s.c + 1 > 200) throw new Error("Import exceeds 200 columns per table.");
    cells += (range.e.r - range.s.r) * (range.e.c - range.s.c + 1);
    if (cells > SHEET_IMPORT_MAX_CELLS) throw new Error("Import exceeds 1,000,000 cells. Split it into smaller files.");
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null, blankrows: true, raw: true });
    return matrixImportTable(source === "csv" ? name.replace(/\.csv$/i, "") : sheetName, matrix, String(i));
  });
  return sheetImportDataSchema.parse({ source, name: name.replace(/\.(csv|xlsx|xls)$/i, "").slice(0, 120) || "Imported base", tables });
}
