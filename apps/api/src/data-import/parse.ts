// CSV/TSV parsing — port of apps/data_import/parsers/csv_parser.py.
// Output matches the Python "sheet" shape so the analyzer is a faithful port.
// (Excel .xlsx is deferred in OSS — needs a parser lib; the route returns 400.)

export interface Sheet {
  name: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  truncated: boolean;
}

const MAX_ROWS = 500_000;

/** Coerce a raw string cell to a native type (port of _coerce_value). */
export function coerceValue(v: string): unknown {
  if (!v) return null;
  const lower = v.toLowerCase();
  if (lower === "true" || lower === "yes") return true;
  if (lower === "false" || lower === "no") return false;
  // Integer — but not "001" / phone-number-like leading zeros.
  if (/^-?\d+$/.test(v) && (!v.startsWith("0") || v === "0" || v === "-0")) {
    const n = Number(v);
    if (Number.isSafeInteger(n)) return n;
  }
  // Float
  if (/^-?\d*\.\d+(e[-+]?\d+)?$/i.test(v) || /^-?\d+(e[-+]?\d+)$/i.test(v)) {
    const f = Number(v);
    if (Number.isFinite(f)) return f;
  }
  return v;
}

// RFC-4180-ish tokenizer: handles quoted fields, embedded newlines, escaped
// quotes ("") and mixed line endings.
function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function detectDelimiter(sample: string): string {
  const line = sample.split(/\r?\n/)[0] ?? "";
  const counts: Record<string, number> = {
    ",": (line.match(/,/g) ?? []).length,
    "\t": (line.match(/\t/g) ?? []).length,
    ";": (line.match(/;/g) ?? []).length,
    "|": (line.match(/\|/g) ?? []).length,
  };
  let best = ",";
  let max = 0;
  for (const [d, n] of Object.entries(counts)) if (n > max) { max = n; best = d; }
  return best;
}

/** Parse CSV/TSV text into a single sheet (matches parse_csv). */
export function parseCsv(text: string, delimiter?: string): Sheet[] {
  // Strip UTF-8 BOM.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!text.trim()) return [];

  const delim = delimiter ?? detectDelimiter(text.slice(0, 4096));
  const matrix = parseDelimited(text, delim).filter(
    (r) => !(r.length === 1 && r[0] === ""),
  );
  if (!matrix.length) return [];

  const headers = matrix[0]!.map((h) => h.trim());
  if (!headers.length) return [];

  const rows: Array<Record<string, unknown>> = [];
  let truncated = false;
  for (let i = 1; i < matrix.length; i++) {
    if (rows.length >= MAX_ROWS) { truncated = true; break; }
    const raw = matrix[i]!;
    const cleaned: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      cleaned[h] = coerceValue((raw[idx] ?? "").trim());
    });
    rows.push(cleaned);
  }

  return [{ name: "Sheet1", columns: headers, rows, truncated }];
}

/** Parse an uploaded data file by extension. Returns [] for unsupported types. */
export function parseDataFile(filename: string, text: string): Sheet[] {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "csv") return parseCsv(text);
  if (ext === "tsv") return parseCsv(text, "\t");
  throw new UnsupportedFileType(ext);
}

export class UnsupportedFileType extends Error {
  constructor(public ext: string) {
    super(`Unsupported file type: .${ext}`);
  }
}
