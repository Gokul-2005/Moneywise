import Papa from 'papaparse';
import { CSV_COLUMNS } from '@moneywise/shared';

export function csvHeaderLine(): string {
  return `${CSV_COLUMNS.join(',')}\r\n`;
}

/**
 * Serialise rows (without header). `escapeFormulae` prefixes cells that start with
 * = + - @ (or tab/CR) with a quote so a spreadsheet never evaluates user text (CSV injection).
 */
export function csvRows(rows: (string | number)[][]): string {
  if (rows.length === 0) return '';
  return `${Papa.unparse(rows, { escapeFormulae: true, newline: '\r\n' })}\r\n`;
}

export interface ParsedCsv {
  fields: string[];
  rows: { values: Record<string, string>; broken: boolean }[];
}

/** Parse a CSV upload. Header names are trimmed and lower-cased; trailing blank rows are dropped. */
export function parseCsv(text: string): ParsedCsv {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // strip a UTF-8 BOM
  const result = Papa.parse<Record<string, string>>(clean, {
    header: true,
    skipEmptyLines: false,
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const brokenRows = new Set(
    result.errors
      .filter((e) => e.type === 'FieldMismatch' && e.row !== undefined)
      .map((e) => e.row as number),
  );
  const rows = result.data.map((values, i) => ({ values, broken: brokenRows.has(i) }));
  while (rows.length > 0 && isBlank(rows[rows.length - 1]?.values)) rows.pop();
  return { fields: result.meta.fields ?? [], rows };
}

export function isBlank(values: Record<string, string> | undefined): boolean {
  return !values || Object.values(values).every((v) => (v ?? '').trim() === '');
}
