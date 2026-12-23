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

/** Evita o Excel tratar nome, telefone +55 ou observação como fórmula. */
function excelSafeCell(value: string): string {
  const flat = flattenCell(value);
  if (/^[=+\-@]/.test(flat)) return `'${flat}`;
  return flat;
}

function csvCell(value: string): string {
  const safe = excelSafeCell(value);
  if (/[;"\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSpreadsheetTable(headers: string[], rows: string[][]): SpreadsheetTable {
  const displayHeaders = headers.map(flattenCell);
  const displayRows = rows.map((row) => row.map(flattenCell));
  const tsv = [displayHeaders, ...displayRows]
    .map((row) => row.map(excelSafeCell).join("\t"))
    .join("\n");
  const csvBody = [displayHeaders, ...displayRows]
    .map((row) => row.map(csvCell).join(";"))
    .join("\r\n");
  return {
    headers: displayHeaders,
    rows: displayRows,
    tsv,
    csv: `\uFEFF${csvBody}`,
  };
}
