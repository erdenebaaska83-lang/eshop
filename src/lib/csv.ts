// CSV for spreadsheets (Excel, Google Sheets): UTF-8 BOM so Cyrillic opens correctly, CRLF line ends, RFC 4180 quoting.
// Text cells that start with = + - @ (or a tab/CR) get a leading apostrophe so a customer-typed name can't run as a
// formula ("CSV injection"). Numbers are written as numbers, so negative amounts stay numeric.

export type Cell = string | number | null | undefined;

function cell(v: Cell) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Cell[][]) {
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** "YYYY-MM-DD" in Ulaanbaatar (UTC+8, no DST) -> the UTC instant that day starts. */
export function ubDayStart(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const utcMidnight = Date.parse(`${day}T00:00:00Z`);
  // Rejects impossible dates like 2026-02-30 (Date would roll them over to March).
  if (Number.isNaN(utcMidnight) || new Date(utcMidnight).toISOString().slice(0, 10) !== day) return null;
  return new Date(utcMidnight - 8 * 3_600_000);
}
