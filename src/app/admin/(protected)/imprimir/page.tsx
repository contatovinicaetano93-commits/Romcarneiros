import Link from "next/link";
import { EmergencyDaySheet } from "@/components/admin/EmergencyDaySheet";
import { PrintButton } from "@/components/admin/PrintButton";
import { SpreadsheetExport } from "@/components/admin/SpreadsheetExport";
import { OPERATION } from "@/lib/constants";
import { buildDaySheetSpreadsheet } from "@/lib/day-sheet-spreadsheet";
import {
  buildEmergencyDaySheet,
  parseEmergencyPrintMode,
} from "@/lib/emergency-print";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function resolveDate(raw: string | undefined): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    if (raw >= OPERATION.startDate && raw <= OPERATION.endDate) return raw;
  }
  const today = todayIsoSaoPaulo();
  if (today >= OPERATION.startDate && today <= OPERATION.endDate) return today;
  return OPERATION.startDate;
}

export default async function AdminImprimirPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const date = resolveDate(firstParam(params.dia));
  const mode = parseEmergencyPrintMode(firstParam(params.modo));
  const autoPrint = firstParam(params.auto) === "1";
  const sheet = buildEmergencyDaySheet(date, mode);
  const spreadsheet = buildDaySheetSpreadsheet(date);

  const filledHref = `/admin/imprimir?dia=${date}&modo=preenchida`;
  const blankHref = `/admin/imprimir?dia=${date}&modo=branco`;
  const planilhaHref = `/admin/imprimir?dia=${date}&modo=preenchida#planilha`;

  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-3 rounded-2xl border border-ink/10 bg-foam p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">
              Emergência
            </p>
            <h1 className="mt-1 font-sans text-xl font-semibold text-ink">
              Folha do dia para imprimir
            </h1>
            <p className="mt-1 max-w-xl text-sm text-ink/60">
              Imprima a agenda com cobranças e espaço para anotar à mão — útil se o sistema cair.
              Para o fechamento, copie a planilha abaixo e cole no Excel.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrintButton autoPrint={autoPrint} label="Imprimir agora" />
            <Link
              href={planilhaHref}
              className="rounded-full border border-olive/30 bg-olive/10 px-4 py-2.5 text-sm font-medium text-olive-deep"
            >
              Ver planilha
            </Link>
            <Link
              href={`/admin?dia=${date}`}
              className="rounded-full border border-ink/15 px-4 py-2.5 text-sm font-medium text-ink"
            >
              Voltar
            </Link>
          </div>
        </div>

        <form method="get" action="/admin/imprimir" className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium uppercase tracking-wide text-ink/45">
            Dia
            <input
              type="date"
              name="dia"
              defaultValue={date}
              min={OPERATION.startDate}
              max={OPERATION.endDate}
              className="ml-2 rounded-xl border border-ink/10 bg-mist px-3 py-2 text-sm text-ink outline-none ring-olive focus:ring-2"
            />
          </label>
          <input type="hidden" name="modo" value={mode} />
          <button
            type="submit"
            className="rounded-full border border-ink/15 bg-mist px-4 py-2 text-sm font-medium text-ink"
          >
            Atualizar
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <Link
            href={filledHref}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              mode === "preenchida"
                ? "bg-olive text-foam"
                : "border border-ink/15 text-ink/70 hover:border-olive/40"
            }`}
          >
            Preenchida (sistema)
          </Link>
          <Link
            href={blankHref}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              mode === "branco"
                ? "bg-olive text-foam"
                : "border border-ink/15 text-ink/70 hover:border-olive/40"
            }`}
          >
            Em branco
          </Link>
        </div>
      </div>

      <div id="planilha">
        <SpreadsheetExport
          table={spreadsheet}
          filename={`rom-folha-${date}.csv`}
          emptyLabel="Nenhuma ficha confirmada neste dia. Quando houver atendimento, ela aparece aqui para copiar."
        />
      </div>

      <div className="print:block">
        <EmergencyDaySheet sheet={sheet} />
      </div>
    </div>
  );
}
