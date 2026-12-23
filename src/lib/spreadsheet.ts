/** Serialização TSV/CSV para colar no Excel (pt-BR usa ponto e vírgula). */

export type SpreadsheetTable = {
  headers: string[];
  rows: string[][];
  tsv: string;
  csv: string;
};

export function centsToSpreadsheet(cents: number | null | undefined): string {
  if (cents == null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function isoDateToBr(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

function flattenCell(value: string): string {
  return value.replace(/\r\n|\n|\r|\t/g, " ").trim();
}

function csvCell(value: string): string {
  const flat = flattenCell(value);
  if (/[;"\n]/.test(flat)) {
    return `"${flat.replace(/"/g, '""')}"`;
  }
  return flat;
}

export function buildSpreadsheetTable(headers: string[], rows: string[][]): SpreadsheetTable {
  const safeHeaders = headers.map(flattenCell);
  const safeRows = rows.map((row) => row.map(flattenCell));
  const tsv = [safeHeaders, ...safeRows].map((row) => row.join("\t")).join("\n");
  const csvBody = [safeHeaders, ...safeRows].map((row) => row.map(csvCell).join(";")).join("\r\n");
  return {
    headers: safeHeaders,
    rows: safeRows,
    tsv,
    csv: `\uFEFF${csvBody}`,
  };
}
