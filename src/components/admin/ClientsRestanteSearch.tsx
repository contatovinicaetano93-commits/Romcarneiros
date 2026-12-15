"use client";

import { useMemo, useState } from "react";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";

export type ClientsRestanteItem = {
  reservationId: string;
  customerName: string;
  customerPhone: string;
  dateLabel: string;
  timeLabel: string;
  amountBrl: string;
  amountLabel: string;
};

type ClientsRestanteSearchProps = {
  items: ClientsRestanteItem[];
};

function normalizeQuery(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Busca e lista A–Z de clientes com sinal pago e restante em aberto (baixa na seção Clientes).
 */
export function ClientsRestanteSearch({ items }: ClientsRestanteSearchProps) {
  const [query, setQuery] = useState("");

  const sorted = useMemo(() => {
    const needle = normalizeQuery(query);
    const filtered = needle
      ? items.filter((item) => {
          const hay = normalizeQuery(
            `${item.customerName} ${item.customerPhone} ${item.dateLabel}`,
          );
          return hay.includes(needle);
        })
      : items;

    return [...filtered].sort((a, b) =>
      a.customerName.localeCompare(b.customerName, "pt-BR", { sensitivity: "base" }),
    );
  }, [items, query]);

  return (
    <section className="rounded-2xl border border-ink/10 bg-foam p-5">
      <h2 className="font-sans text-lg font-semibold text-ink">Baixa do restante</h2>
      <p className="mt-1 text-sm text-ink/55">
        Clientes com <strong className="font-semibold text-ink">sinal pago</strong> e valor em aberto.
        Busque pelo nome (lista em ordem alfabética) e confirme PIX Rede ou Cartão.
      </p>

      <label className="mt-4 block text-sm text-ink/60">
        Buscar cliente
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome ou WhatsApp…"
          autoComplete="off"
          className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
        />
      </label>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink/45">Nenhuma pendência de restante agora.</p>
      ) : sorted.length === 0 ? (
        <p className="mt-4 text-sm text-ink/45">Nenhum cliente encontrado para “{query.trim()}”.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {sorted.map((item) => (
            <li key={item.reservationId}>
              <RestanteSettleCard
                reservationId={item.reservationId}
                customerName={item.customerName}
                customerPhone={item.customerPhone}
                dateLabel={item.dateLabel}
                timeLabel={item.timeLabel}
                amountBrl={item.amountBrl}
                amountLabel={item.amountLabel}
                nextPath="/admin/clientes"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
