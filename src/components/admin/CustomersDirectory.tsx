"use client";

import { useMemo, useState } from "react";
import { CustomerExpandable } from "@/components/admin/CustomerExpandable";
import type { ReservationDetailModel } from "@/lib/reservation-detail";
import type { RescheduleOptions } from "@/lib/reschedule-types";

export type CustomerDirectoryEntry = {
  name: string;
  phone: string;
  reservationsCount: number;
  lastDate: string;
  reservations: ReservationDetailModel[];
};

type CustomersDirectoryProps = {
  customers: CustomerDirectoryEntry[];
  rescheduleOptions: Record<string, RescheduleOptions>;
};

function normalizeQuery(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Lista de clientes em ordem alfabética, com busca por nome ou telefone.
 */
export function CustomersDirectory({ customers, rescheduleOptions }: CustomersDirectoryProps) {
  const [query, setQuery] = useState("");

  const sorted = useMemo(() => {
    const needle = normalizeQuery(query);
    const filtered = needle
      ? customers.filter((customer) => {
          const hay = normalizeQuery(`${customer.name} ${customer.phone}`);
          return hay.includes(needle);
        })
      : customers;

    return [...filtered].sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }),
    );
  }, [customers, query]);

  return (
    <section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-sans text-lg font-semibold text-ink">Todos os clientes</h2>
          <p className="mt-1 text-sm text-ink/55">
            Ordem alfabética. Abra o cliente para ver reservas, dar baixa ou cancelar a ficha.
          </p>
        </div>
        <label className="block w-full text-sm text-ink/60 sm:max-w-xs">
          Buscar
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nome ou WhatsApp…"
            autoComplete="off"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
          />
        </label>
      </div>

      {customers.length === 0 ? (
        <p className="mt-6 text-sm text-ink/60">
          Nenhum cliente ainda — as reservas alimentam esta lista.
        </p>
      ) : sorted.length === 0 ? (
        <p className="mt-6 text-sm text-ink/50">Nenhum cliente encontrado para “{query.trim()}”.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {sorted.map((customer) => (
            <li key={customer.phone}>
              <CustomerExpandable
                name={customer.name}
                phone={customer.phone}
                reservationsCount={customer.reservationsCount}
                lastDate={customer.lastDate}
                reservations={customer.reservations}
                rescheduleOptions={rescheduleOptions}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
