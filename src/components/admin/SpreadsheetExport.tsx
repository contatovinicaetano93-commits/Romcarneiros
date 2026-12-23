"use client";

import { useState } from "react";
import type { SpreadsheetTable } from "@/lib/spreadsheet";

type SpreadsheetExportProps = {
  table: SpreadsheetTable;
  filename: string;
  emptyLabel: string;
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SpreadsheetExport({ table, filename, emptyLabel }: SpreadsheetExportProps) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    const ok = await copyText(table.tsv);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="print:hidden space-y-3 rounded-2xl border border-ink/10 bg-foam p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">Planilha</p>
          <h2 className="mt-1 font-sans text-lg font-semibold text-ink">Copiar para o Excel</h2>
          <p className="mt-1 max-w-xl text-sm text-ink/60">
            Copie a tabela e cole na planilha de controle. Os valores vão em colunas, sem redigitar
            ficha por ficha.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onCopy()}
            className="cta-green rounded-full px-4 py-2.5 text-sm font-semibold"
          >
            {copied ? "Copiado" : "Copiar para colar"}
          </button>
          <button
            type="button"
            onClick={() => downloadCsv(table.csv, filename)}
            className="rounded-full border border-ink/15 px-4 py-2.5 text-sm font-medium text-ink"
          >
            Baixar para Excel
          </button>
        </div>
      </div>

      {table.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink/15 bg-mist/60 px-3 py-4 text-sm text-ink/55">
          {emptyLabel}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
          <table className="min-w-full border-collapse text-left text-xs text-ink">
            <thead>
              <tr className="border-b border-ink/15 bg-mist/70">
                {table.headers.map((header) => (
                  <th key={header} className="whitespace-nowrap px-2.5 py-2 font-semibold">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-ink/10 align-top">
                  {row.map((cell, cellIndex) => (
                    <td key={`${rowIndex}-${cellIndex}`} className="whitespace-nowrap px-2.5 py-2">
                      {cell || "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
