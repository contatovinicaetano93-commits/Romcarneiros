import { ClientsRestanteSearch } from "@/components/admin/ClientsRestanteSearch";
import { CustomersDirectory } from "@/components/admin/CustomersDirectory";
import { PageHeader } from "@/components/admin/PageHeader";
import { RescheduleFlash } from "@/components/admin/RescheduleFlash";
import { WalkInReservationForm } from "@/components/admin/WalkInReservationForm";
import { formatBRL, formatDate } from "@/lib/format";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { listPricedServices } from "@/lib/pricing";
import { rescheduleOptionsById } from "@/lib/reschedule-reservation";
import { buildReservationDetail } from "@/lib/reservation-detail";
import {
  ensureStoreReady,
  getReservation,
  listCustomersFromReservations,
  listReservations,
  listPendingRestante,
  listReservationsByPhone,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const baixa = firstParam(params.baixa);
  const walkin = firstParam(params.walkin);
  const walkinModo = firstParam(params.modo);
  const flashCliente = firstParam(params.cliente);
  const cancelar = firstParam(params.cancelar);
  const troca = firstParam(params.troca);
  const flashProfissional = firstParam(params.profissional);
  const falta = firstParam(params.falta);
  const msg = firstParam(params.msg);
  const today = todayIsoSaoPaulo();
  const services = listPricedServices({ activeOnly: true });

  const customers = listCustomersFromReservations().map((customer) => ({
    name: customer.name,
    phone: customer.phone,
    reservationsCount: customer.reservations,
    lastDate: customer.lastDate,
    reservations: listReservationsByPhone(customer.phone).map((reservation) =>
      buildReservationDetail(reservation),
    ),
  }));

  const pendingRestante = listPendingRestante()
    .map((entry) => {
      const reservation = getReservation(entry.reservationId);
      if (!reservation) return null;
      return {
        reservationId: entry.reservationId,
        customerName: reservation.customerName,
        customerPhone: reservation.customerPhone,
        dateLabel: formatDate(reservation.date),
        timeLabel: reservation.startTime,
        amountBrl: amountBrlFromCents(entry.amountCents),
        amountLabel: formatBRL(entry.amountCents),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item != null)
    .sort((a, b) =>
      a.customerName.localeCompare(b.customerName, "pt-BR", { sensitivity: "base" }),
    );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Clientes"
        description="Cadastre quem chegou no balcão, busque quem já pagou o sinal para baixa do restante, ou abra a ficha na lista alfabética."
      />

      {walkin === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Ficha criada{flashCliente ? ` para ${flashCliente}` : ""}.{" "}
          {walkinModo === "integral"
            ? "Pagamento integral: aparece na agenda e na baixa do valor total após o serviço."
            : "Sinal registrado e horário ocupado na agenda."}
        </p>
      ) : null}
      {walkin === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível criar a entrada no balcão."}
        </p>
      ) : null}
      {cancelar === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Reserva cancelada{flashCliente ? ` de ${flashCliente}` : ""}. Horário liberado na agenda.
        </p>
      ) : null}
      {cancelar === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível cancelar a reserva."}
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

      <WalkInReservationForm
        services={services}
        defaultDate={today}
        nextPath="/admin/clientes"
      />
      <ClientsRestanteSearch items={pendingRestante} />
      <CustomersDirectory
        customers={customers}
        rescheduleOptions={rescheduleOptionsById(listReservations())}
      />
    </div>
  );
}
