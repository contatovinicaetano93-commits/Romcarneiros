import {
  importExtractAction,
  syncRedeDayAction,
} from "@/app/admin/actions";
import { AdminStickySubmit, AdminSubmitButton } from "@/components/admin/AdminStickySubmit";
import { LedgerEntryEditor } from "@/components/admin/LedgerEntryEditor";
import { PageHeader } from "@/components/admin/PageHeader";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { WalkInReservationForm } from "@/components/admin/WalkInReservationForm";
import { listActiveServices } from "@/lib/catalog";
import { formatBRL, formatDate } from "@/lib/format";
import { isRedeSalesConfigured } from "@/lib/payments/rede/client";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import {
  ensureStoreReady,
  getReservation,
  listLedgerEntries,
  listPendingRestante,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export default async function CaixaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const entries = listLedgerEntries();
  const pendingRestante = [...listPendingRestante()].sort((a, b) => {
    const ra = getReservation(a.reservationId);
    const rb = getReservation(b.reservationId);
    const byDate = (ra?.date ?? "").localeCompare(rb?.date ?? "");
    if (byDate !== 0) return byDate;
    return (ra?.startTime ?? "").localeCompare(rb?.startTime ?? "");
  });
  const redeReady = isRedeSalesConfigured();
  const today = todayIsoSaoPaulo();

  const baixa = firstParam(params.baixa);
  const walkin = firstParam(params.walkin);
  const walkinModo = firstParam(params.modo);
  const walkinCliente = firstParam(params.cliente);
  const edit = firstParam(params.edit);
  const extrato = firstParam(params.extrato);
  const rede = firstParam(params.rede);
  const msg = firstParam(params.msg);
  const matched = firstParam(params.matched);
  const unmatched = firstParam(params.unmatched);
  const settled = firstParam(params.settled);
  const fetched = firstParam(params.fetched);
  const serviceNameById = new Map(listActiveServices().map((s) => [s.id, s.name]));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Caixa"
        description="Frente de caixa: entrada de cliente no balcão, baixa do restante, conciliação Rede/CSV e edição de lançamentos. O sinal PIX Itaú do site entra sozinho."
      />

      {walkin === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Ficha criada{walkinCliente ? ` para ${walkinCliente}` : ""}.{" "}
          {walkinModo === "integral"
            ? "Pagamento integral: horário na agenda e valor total pendente para baixa após o serviço."
            : "Sinal registrado; horário na agenda e restante em aberto para baixa."}
        </p>
      ) : null}
      {walkin === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível criar a entrada no balcão."}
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
      {edit === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Lançamento atualizado.
        </p>
      ) : null}
      {edit === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível editar o lançamento."}
        </p>
      ) : null}
      {extrato === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Extrato importado: {matched ?? "0"} conciliado(s)
          {settled && settled !== "0" ? ` · ${settled} restante(s) baixado(s)` : ""}
          {unmatched && unmatched !== "0" ? ` · ${unmatched} sem correspondente` : ""}.
        </p>
      ) : null}
      {extrato === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Falha ao importar o extrato."}
        </p>
      ) : null}
      {rede === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Rede sincronizada: {fetched ?? "0"} venda(s) · {matched ?? "0"} conciliado(s)
          {settled && settled !== "0" ? ` · ${settled} restante(s) baixado(s)` : ""}
          {unmatched && unmatched !== "0" ? ` · ${unmatched} sem correspondente` : ""}.
        </p>
      ) : null}
      {rede === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Falha ao sincronizar a Rede."}
        </p>
      ) : null}

      <WalkInReservationForm defaultDate={today} nextPath="/admin/caixa" />

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Baixa na maquininha</h2>
        <p className="mt-1 text-sm text-ink/55">
          Cobrou na Rede? Toque em <strong className="font-semibold text-ink">PIX Rede</strong> ou{" "}
          <strong className="font-semibold text-ink">Cartão</strong>. Se preferir, o extrato/API da
          noite também pode baixar sozinho.
        </p>
        {pendingRestante.length === 0 ? (
          <p className="mt-4 text-sm text-ink/45">Nenhuma pendência de restante agora.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pendingRestante.map((entry) => {
              const reservation = getReservation(entry.reservationId);
              return (
                <li key={entry.id}>
                  <RestanteSettleCard
                    reservationId={entry.reservationId}
                    customerName={reservation?.customerName ?? entry.reservationId}
                    customerPhone={reservation?.customerPhone}
                    dateLabel={reservation ? formatDate(reservation.date) : "—"}
                    timeLabel={reservation?.startTime ?? "—"}
                    amountBrl={amountBrlFromCents(entry.amountCents)}
                    amountLabel={formatBRL(entry.amountCents)}
                    nextPath="/admin/caixa"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Sincronizar Rede do dia</h2>
        <p className="mt-1 text-sm text-ink/55">
          Puxa vendas da maquininha (PIX, crédito e débito) via API Gestão de Vendas e concilia com
          o caixa. Precisa de <code className="text-xs">REDE_CLIENT_ID</code>,{" "}
          <code className="text-xs">REDE_CLIENT_SECRET</code> e <code className="text-xs">REDE_PV</code>.
        </p>
        <form action={syncRedeDayAction} className="mt-4 space-y-3">
          <label className="block text-sm text-ink/60">
            Data
            <input
              type="date"
              name="date"
              defaultValue={today}
              className="mt-1 block rounded-lg border border-ink/10 bg-mist px-3 py-2 text-sm outline-none ring-olive focus:ring-2"
            />
          </label>
          <AdminStickySubmit>
            <AdminSubmitButton
              label="Buscar vendas Rede"
              pendingLabel="Buscando Rede…"
              disabled={!redeReady}
              className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
            />
          </AdminStickySubmit>
        </form>
        {!redeReady ? (
          <p className="mt-3 text-xs text-ink/45">
            API Rede ainda sem PV/credenciais no ambiente — use o CSV abaixo enquanto isso.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Importar extrato do dia</h2>
        <p className="mt-1 text-sm text-ink/55">
          Rodrigo manda o relatório à noite → Amanda cola ou envia o CSV. A conciliação casa com
          baixas manuais por <strong>valor / NSU / TID</strong> — não depende do nome no cartão.
          Colunas: <code className="text-xs">data;valor;nsu;referencia;fonte</code> (aliases Rede
          como <code className="text-xs">valor bruto</code>, <code className="text-xs">modalidade</code>,{" "}
          <code className="text-xs">tid</code>). Fonte:{" "}
          <code className="text-xs">pix_conta | pix_rede | credito | debito</code>.
        </p>
        <form action={importExtractAction} className="mt-4 space-y-3">
          <label className="block text-sm text-ink/60">
            Arquivo CSV
            <input
              type="file"
              name="extract"
              accept=".csv,text/csv,text/plain"
              className="mt-1 block w-full text-sm"
            />
          </label>
          <label className="block text-sm text-ink/60">
            Ou cole o conteúdo
            <textarea
              name="extractText"
              rows={5}
              placeholder={
                "data;valor;nsu;referencia;fonte\n11/12/2026;150,00;NSU123;;credito\n11/12/2026;45,00;;TXIDABC;pix_rede"
              }
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2 font-mono text-xs outline-none ring-olive focus:ring-2"
            />
          </label>
          <AdminStickySubmit>
            <AdminSubmitButton label="Conciliar extrato" pendingLabel="Conciliando…" />
          </AdminStickySubmit>
        </form>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-sans text-lg font-semibold text-ink">Livro de lançamentos</h2>
          <p className="mt-1 text-sm text-ink/55">
            Toque para ver cliente, horário e editar status/canal/valor. Cartão com nome diferente
            da reserva: anote no campo “quem pagou” — a conciliação Rede usa valor/NSU, não o nome.
          </p>
        </div>
        {entries.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/50">
            Sem lançamentos ainda. Reservas geram o sinal; o restante entra na baixa ou no extrato
            Rede/CSV.
          </p>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => {
              const reservation = getReservation(entry.reservationId);
              const serviceSummary = reservation
                ? reservation.serviceIds
                    .map((id) => serviceNameById.get(id) ?? id)
                    .join(" · ")
                : undefined;
              return (
                <LedgerEntryEditor
                  key={entry.id}
                  entry={entry}
                  customerName={reservation?.customerName ?? entry.reservationId}
                  customerPhone={reservation?.customerPhone}
                  reservationDate={reservation?.date}
                  reservationTime={reservation?.startTime}
                  serviceSummary={serviceSummary}
                />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
