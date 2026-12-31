// RFC 4180 CSV: a writer (CRLF line ends, a field quoted when it holds a comma, a quote, CR or LF, quotes doubled)
// and a reader for imports (quoted fields, doubled quotes, CRLF or LF, a leading byte-order mark dropped).

/** One field, quoted when it must be. */
export function field(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * A text cell a spreadsheet would run as a formula (it starts with = + - @, a tab or a CR) gets a leading
 * apostrophe, so an imported vendor name cannot become a formula in the accountant's sheet. Numbers are left alone.
 */
export function safeText(value: string | null | undefined): string {
  const text = value ?? "";
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

/** A whole file: the header, then one line per row, each line ending CRLF. */
export function writeCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  return [header, ...rows].map((r) => r.map(field).join(",") + "\r\n").join("");
}

/** Rows of fields; throws CSV_UNCLOSED_QUOTE when a quoted field never ends. */
export function readCsv(text: string): string[][] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell === "") {
      quoted = true;
      i++;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
      i++;
    } else if (ch === "\r" || ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i += ch === "\r" && s[i + 1] === "\n" ? 2 : 1;
    } else {
      cell += ch;
      i++;
    }
  }
  if (quoted) throw new Error("CSV_UNCLOSED_QUOTE");
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** CSV text as objects keyed by the header (lower-cased, trimmed, spaces to underscores). */
export function csvObjects(text: string): Array<Record<string, string>> {
  const [head, ...rows] = readCsv(text);
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}
