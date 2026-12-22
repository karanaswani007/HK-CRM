import { suggestField } from "./constants";
import type { ImportRow } from "./types";

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ""));
}

export async function parseSpreadsheet(file: File): Promise<{ headers: string[]; rows: string[][] }> {
  const name = file.name.toLowerCase();
  if (!name.endsWith(".csv") && !name.endsWith(".xlsx") && !name.endsWith(".xls")) {
    throw new Error("Use a CSV, XLS or XLSX file.");
  }
  if (file.size > 5_000_000) throw new Error("Keep files under 5 MB.");
  let matrix: string[][];
  if (name.endsWith(".csv")) {
    matrix = parseCsv(await file.text());
  } else {
    const XLSX = await import("xlsx");
    const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = book.Sheets[book.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    });
    matrix = raw.map((line) => line.map((cell) => String(cell ?? "").trim()));
  }
  if (matrix.length < 2) throw new Error("The file needs a header row and at least one lead.");
  const headers = matrix[0].map((header, i) => header || `Column ${i + 1}`);
  const rows = matrix.slice(1, 2001);
  return { headers, rows };
}

export function toImportRows(headers: string[], rows: string[][], mapping: Record<string, string>): ImportRow[] {
  return rows.map((row, index) => {
    const pick = (field: string) => {
      const header = Object.entries(mapping).find(([, value]) => value === field)?.[0];
      if (!header) return "";
      const at = headers.indexOf(header);
      return at >= 0 ? (row[at] ?? "") : "";
    };
    return {
      rowNumber: index + 2,
      name: pick("name"),
      phone: pick("phone"),
      whatsapp: pick("whatsapp"),
      email: pick("email"),
      city: pick("city"),
      state: pick("state"),
      country: pick("country"),
      education: pick("education"),
      profession: pick("profession"),
      age: pick("age"),
      source: pick("source"),
      campaign: pick("campaign"),
      product: pick("product"),
      priority: pick("priority").toLowerCase(),
      notes: pick("notes"),
      force: false,
    };
  });
}

export function initialMapping(headers: string[]) {
  const used = new Set<string>();
  const mapping: Record<string, string> = {};
  for (const header of headers) {
    let field = suggestField(header);
    if (field !== "ignore" && used.has(field)) field = "ignore";
    if (field !== "ignore") used.add(field);
    mapping[header] = field;
  }
  return mapping;
}
