import { OPERATION } from "@/lib/constants";
import type { EmergencyDaySheet as EmergencyDaySheetModel } from "@/lib/emergency-print";
import { formatDate } from "@/lib/format";

type EmergencyDaySheetProps = {
  sheet: EmergencyDaySheetModel;
};

function CheckCell({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-ink/55">
      <span className="inline-block h-3.5 w-3.5 rounded-sm border border-ink/40" aria-hidden />
      {label}
    </span>
  );
}

export function EmergencyDaySheet({ sheet }: EmergencyDaySheetProps) {
  const isBlank = sheet.mode === "branco";

  return (
    <div className="emergency-sheet bg-white text-ink">
      <header className="border-b border-ink/20 pb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/50">
          Rom Carneiros · Folha de emergência
        </p>
        <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight">
          {formatDate(sheet.date)}
        </h1>
        <p className="mt-1 text-xs text-ink/60">
          {OPERATION.venue} · {OPERATION.openHour}h–{OPERATION.closeHour}h ·{" "}
          {isBlank
            ? "Grade em branco para anotar à mão"
            : `${sheet.rows.length} ficha${sheet.rows.length === 1 ? "" : "s"} no sistema`}
        </p>
        {!isBlank ? (
          <p className="mt-2 text-xs text-ink/55">
            Previsto {sheet.overview.expectedTotalLabel} · Já recebido {sheet.overview.paidLabel} ·
            Falta {sheet.overview.pendingRestanteLabel}
          </p>
        ) : null}
      </header>

      {isBlank ? (
        <table className="mt-4 w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-ink/30 text-left">
              <th className="w-[8%] py-1.5 pr-2 font-semibold">Hora</th>
              <th className="w-[18%] py-1.5 pr-2 font-semibold">Cliente</th>
              <th className="w-[14%] py-1.5 pr-2 font-semibold">Tel</th>
              <th className="w-[24%] py-1.5 pr-2 font-semibold">Serviços / profissional</th>
              <th className="w-[12%] py-1.5 pr-2 font-semibold">Sinal / Rest.</th>
              <th className="w-[12%] py-1.5 pr-2 font-semibold">Chegou</th>
              <th className="w-[12%] py-1.5 font-semibold">Obs</th>
            </tr>
          </thead>
          <tbody>
            {sheet.blankSlots.map((slot) => (
              <tr key={slot.time} className="border-b border-ink/15 align-top">
                <td className="py-2.5 pr-2 font-semibold tabular-nums">{slot.time}</td>
                <td className="py-2.5 pr-2">
                  <div className="h-4 border-b border-dotted border-ink/25" />
                </td>
                <td className="py-2.5 pr-2">
                  <div className="h-4 border-b border-dotted border-ink/25" />
                </td>
                <td className="py-2.5 pr-2">
                  <div className="mb-1.5 h-4 border-b border-dotted border-ink/25" />
                  <div className="h-4 border-b border-dotted border-ink/25" />
                </td>
                <td className="py-2.5 pr-2">
                  <div className="space-y-1">
                    <CheckCell label="Sinal" />
                    <CheckCell label="Rest." />
                  </div>
                </td>
                <td className="py-2.5 pr-2">
                  <CheckCell label="Sim" />
                </td>
                <td className="py-2.5">
                  <div className="h-4 border-b border-dotted border-ink/25" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="mt-4 space-y-3">
          {sheet.rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-ink/20 px-3 py-6 text-sm text-ink/55">
              Nenhuma ficha ativa neste dia no sistema. Use o modo em branco para anotar à mão.
            </p>
          ) : (
            sheet.rows.map((row) => (
              <article
                key={row.reservationId}
                className="break-inside-avoid rounded-lg border border-ink/20 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-sans text-sm font-semibold">
                      <span className="tabular-nums">
                        {row.startTime}
                        {row.endTime ? `–${row.endTime}` : ""}
                      </span>
                      {" · "}
                      {row.customerName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink/60">
                      Tel {row.customerPhone || "—"} · {row.statusLabel}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-ink/70">
                    <p>Total {row.totalLabel}</p>
                    <p>Sinal {row.depositLabel}</p>
                    <p className="font-semibold">Restante {row.remainingLabel}</p>
                  </div>
                </div>

                <ul className="mt-2 space-y-0.5 text-[11px] text-ink/75">
                  {row.serviceLines.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>

                {row.notes ? (
                  <p className="mt-1.5 text-[11px] text-ink/55">Obs sistema: {row.notes}</p>
                ) : null}

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-ink/10 pt-2">
                  <CheckCell label="Chegou" />
                  <CheckCell label="Sinal ok" />
                  <CheckCell label="Restante ok" />
                  <span className="inline-flex min-w-[10rem] flex-1 items-end gap-1.5 text-[10px] uppercase tracking-wide text-ink/55">
                    Obs
                    <span className="mb-0.5 h-3 flex-1 border-b border-dotted border-ink/30" />
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      <footer className="mt-6 border-t border-ink/15 pt-3 text-[10px] text-ink/45">
        Use esta folha se o sistema estiver fora. Depois lance no painel (agenda / balcão / caixa).
      </footer>
    </div>
  );
}
