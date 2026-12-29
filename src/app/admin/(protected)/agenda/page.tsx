import Link from "next/link";
import { OpsKanbanBoard } from "@/components/admin/OpsKanbanBoard";
import { PageHeader } from "@/components/admin/PageHeader";
import { RescheduleFlash } from "@/components/admin/RescheduleFlash";
import { rescheduleOptionsById } from "@/lib/reschedule-reservation";
import { OPERATION, isOperationOpenDate, priceMultiplierForDate } from "@/lib/constants";
import { formatBRL, formatDate } from "@/lib/format";
import { buildOpsDayBoard, operationDates } from "@/lib/ops-board";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { listPricedServices } from "@/lib/pricing";
import { professionalIdsForService } from "@/lib/professionals";
import { listCustomerScheduleClashes } from "@/lib/customer-schedule";
import { ensureStoreReady, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function resolveBoardDate(raw: string | undefined): string {
  if (raw && isOperationOpenDate(raw)) return raw;
  const today = todayIsoSaoPaulo();
  if (isOperationOpenDate(today)) return today;
  return OPERATION.startDate;
}

export default async function AdminAgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const baixa = firstParam(params.baixa);
  const cancelar = firstParam(params.cancelar);
  const troca = firstParam(params.troca);
  const flashProfissional = firstParam(params.profissional);
  const falta = firstParam(params.falta);
  const walkin = firstParam(params.walkin);
  const flashCliente = firstParam(params.cliente);
  const msg = firstParam(params.msg);
  const date = resolveBoardDate(firstParam(params.dia));

  const reservations = listReservations();
  const board = buildOpsDayBoard(date, reservations);
  const customerClashes = listCustomerScheduleClashes(reservations, date);
  const dates = operationDates().map((iso) => ({ iso, label: formatDate(iso) }));
  const multiplier = priceMultiplierForDate(date);
  const services = listPricedServices({ activeOnly: true }).map((service) => ({
    id: service.id,
    name: service.name,
    durationMinutes: service.durationMinutes ?? 60,
    priceCents:
      service.priceCents == null ? null : Math.round(service.priceCents * multiplier),
    priceLabel: formatBRL(
      service.priceCents == null ? null : Math.round(service.priceCents * multiplier),
    ),
    professionalIds: professionalIdsForService(service.id),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Chão de loja"
        title="Agenda do dia"
        description="Veja quem já pagou em cada cadeira. Horário livre aparece como Livre. PIX ainda não pago segura o horário, mas não entra como atendimento. Encaixe na maquininha continua amarelo até a baixa."
      />

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/admin/imprimir?dia=${date}&modo=preenchida`}
          className="rounded-full border border-ink/15 bg-foam px-4 py-2 text-sm font-medium text-ink"
        >
          Imprimir este dia
        </Link>
        <Link
          href={`/admin/imprimir?dia=${date}&modo=preenchida#planilha`}
          className="rounded-full border border-olive/30 bg-olive/10 px-4 py-2 text-sm font-medium text-olive-deep"
        >
          Planilha do dia
        </Link>
        <Link
          href="/admin/reservas"
          className="rounded-full border border-ink/15 bg-mist px-4 py-2 text-sm font-medium text-ink"
        >
          Ver reservas por etapa
        </Link>
      </div>

      {multiplier > 1 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">
          Em 31/12 os serviços têm acréscimo de 20%. O encaixe já mostra o valor com esse acréscimo.
        </p>
      ) : null}

      {customerClashes.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">
          <p className="font-medium">Mesma cliente em dois horários sobrepostos:</p>
          <ul className="mt-1 list-disc pl-5">
            {customerClashes.map((clash, index) => (
              <li key={`${clash.customerName}-${clash.detail}-${index}`}>
                {clash.customerName}: {clash.detail}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {walkin === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Encaixe feito{flashCliente ? ` para ${flashCliente}` : ""}. A ficha já aparece na agenda.
        </p>
      ) : null}
      {walkin === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível encaixar. Escolha outro horário livre."}
        </p>
      ) : null}
      {baixa === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Restante baixado. A reserva foi marcada como concluída.
        </p>
      ) : null}
      {baixa === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível baixar o restante."}
        </p>
      ) : null}
      {cancelar === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Reserva cancelada{flashCliente ? ` de ${flashCliente}` : ""}. Horário liberado.
        </p>
      ) : null}
      {cancelar === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível cancelar a reserva."}
        </p>
      ) : null}
      {troca === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Profissional atualizado
          {flashCliente ? ` para ${flashCliente}` : ""}
          {flashProfissional ? `: ${flashProfissional}` : ""}.
        </p>
      ) : null}
      {troca === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível trocar o profissional."}
        </p>
      ) : null}

      {falta === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Falta marcada{flashCliente ? ` para ${flashCliente}` : ""}. Horário liberado. O sinal
          permanece no caixa.
        </p>
      ) : null}
      {falta === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível marcar a falta."}
        </p>
      ) : null}

      <RescheduleFlash params={params} />

      <OpsKanbanBoard
        board={board}
        rescheduleOptions={rescheduleOptionsById(reservations, date)}
        dates={dates}
        services={services}
        nextPath={`/admin/agenda?dia=${date}`}
      />
    </div>
  );
}
