import {
  importExtractAction,
  settleRestanteAction,
  syncRedeDayAction,
} from "@/app/admin/actions";
import { AdminStickySubmit, AdminSubmitButton } from "@/components/admin/AdminStickySubmit";
import { PageHeader } from "@/components/admin/PageHeader";
import { formatBRL } from "@/lib/format";
import {
  PAYMENT_CHANNEL_LABEL,
  PAYMENT_KIND_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/labels";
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

export default async function CaixaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const entries = listLedgerEntries();
  const pendingRestante = listPendingRestante();
  const redeReady = isRedeSalesConfigured();
  const today = todayIsoSaoPaulo();

  const baixa = firstParam(params.baixa);
  const extrato = firstParam(params.extrato);
  const rede = firstParam(params.rede);
  const msg = firstParam(params.msg);
  const matched = firstParam(params.matched);
  const unmatched = firstParam(params.unmatched);
  const settled = firstParam(params.settled);
  const fetched = firstParam(params.fetched);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Caixa"
        description="Sinal (PIX Conta Itaú) · restante presencial (PIX Rede ou crédito/débito) · conciliação do extrato."
      />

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

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Pendências de restante</h2>
        <p className="mt-1 text-sm text-ink/55">
          Na chegada, Amanda pode dar baixa na hora (PIX Rede ou crédito/débito). Se preferir,
          o extrato da noite (Rodrigo) também baixa automaticamente quando o valor casar com uma
          única pendência.
        </p>
        {pendingRestante.length === 0 ? (
          <p className="mt-4 text-sm text-ink/45">Nenhuma pendência de restante agora.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pendingRestante.map((entry) => {
              const reservation = getReservation(entry.reservationId);
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-3 rounded-xl border border-ink/10 bg-mist/60 p-4 sm:flex-row sm:items-end sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {reservation?.customerName ?? entry.reservationId}
                    </p>
                    <p className="text-sm text-ink/55">
                      {formatBRL(entry.amountCents)} · {entry.externalReference}
                    </p>
                  </div>
                  <form action={settleRestanteAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="reservationId" value={entry.reservationId} />
                    <input
                      type="hidden"
                      name="amountBrl"
                      value={(entry.amountCents / 100).toFixed(2)}
                    />
                    <label className="text-xs text-ink/55">
                      Canal
                      <select
                        name="channel"
                        defaultValue="card_machine"
                        className="mt-1 block rounded-lg border border-ink/10 bg-foam px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                      >
                        <option value="card_machine">Crédito/Débito</option>
                        <option value="pix_rede">PIX Rede</option>
                      </select>
                    </label>
                    <label className="text-xs text-ink/55">
                      NSU
                      <input
                        name="nsu"
                        className="mt-1 block rounded-lg border border-ink/10 bg-foam px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                        placeholder="opcional"
                      />
                    </label>
                    <button
                      type="submit"
                      className="relative z-10 cta-green min-h-10 rounded-full px-4 py-2 text-xs font-semibold"
                    >
                      Dar baixa
                    </button>
                  </form>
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
          Rodrigo manda o relatório à noite → Amanda cola ou envia o CSV. Colunas aceitas:{" "}
          <code className="text-xs">data;valor;nsu;referencia;fonte</code> (ou aliases Rede como{" "}
          <code className="text-xs">valor bruto</code>, <code className="text-xs">modalidade</code>,{" "}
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

      <section>
        <h2 className="mb-3 font-sans text-lg font-semibold text-ink">Lançamentos</h2>
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-foam">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-ink/50">
              <tr>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Canal</th>
                <th className="px-4 py-3 font-medium">Valor</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Extrato</th>
                <th className="px-4 py-3 font-medium">Referência</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-ink/50">
                    Sem lançamentos ainda. Reservas geram o sinal; o restante entra na baixa ou no
                    extrato Rede/CSV.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="border-t border-ink/5">
                    <td className="px-4 py-3">{PAYMENT_KIND_LABEL[entry.kind]}</td>
                    <td className="px-4 py-3">{PAYMENT_CHANNEL_LABEL[entry.channel]}</td>
                    <td className="px-4 py-3">{formatBRL(entry.amountCents)}</td>
                    <td className="px-4 py-3">{PAYMENT_STATUS_LABEL[entry.status]}</td>
                    <td className="px-4 py-3 text-xs text-ink/55">
                      {entry.reconciledAt ? "Conciliado" : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink/60">
                      {entry.externalReference}
                      {entry.nsu ? ` · NSU ${entry.nsu}` : ""}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
