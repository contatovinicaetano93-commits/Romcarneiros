"use client";

import { useMemo, useState, type ReactNode } from "react";

export type ReservasKanbanSearchCard = {
  id: string;
  searchText: string;
  card: ReactNode;
};

export type ReservasKanbanSearchColumn = {
  id: string;
  title: string;
  hint: string;
  tone: string;
  cards: ReservasKanbanSearchCard[];
};

function normalizeQuery(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Filtra as fichas já carregadas em todas as colunas. Não consulta o servidor.
 */
export function ReservasKanbanSearch({ columns }: { columns: ReservasKanbanSearchColumn[] }) {
  const [query, setQuery] = useState("");
  const needle = normalizeQuery(query);

  const visibleColumns = useMemo(() => {
    if (!needle) return columns;
    return columns.map((column) => ({
      ...column,
      cards: column.cards.filter((card) => normalizeQuery(card.searchText).includes(needle)),
    }));
  }, [columns, needle]);

  const matchCount = visibleColumns.reduce((total, column) => total + column.cards.length, 0);

  return (
    <div className="space-y-3">
      <label className="block text-sm text-ink/60">
        Pesquisar
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome da cliente…"
          autoComplete="off"
          enterKeyHint="search"
          className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-base outline-none ring-olive focus:ring-2 sm:text-sm"
        />
      </label>
      {needle ? (
        <p className="text-sm text-ink/55">
          {matchCount === 0
            ? `Nenhuma ficha encontrada para “${query.trim()}”.`
            : `${matchCount} ${matchCount === 1 ? "ficha encontrada" : "fichas encontradas"}.`}
        </p>
      ) : null}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {visibleColumns.map((column) => (
          <section
            key={column.id}
            className={`w-[85vw] shrink-0 rounded-2xl border p-3 sm:w-72 ${column.tone}`}
          >
            <h2 className="font-sans text-base font-semibold text-ink">{column.title}</h2>
            <p className="mt-1 text-xs text-ink/55">{column.hint}</p>
            <p className="mt-2 text-xs font-medium text-ink/45">
              {column.cards.length} {column.cards.length === 1 ? "ficha" : "fichas"}
            </p>
            <div className="mt-3 space-y-2">
              {column.cards.length === 0 ? (
                <p className="rounded-xl bg-white/70 px-3 py-4 text-sm text-ink/45">
                  {needle ? "Nenhuma com esse nome." : "Nenhuma aqui."}
                </p>
              ) : (
                column.cards.map((card) => <div key={card.id}>{card.card}</div>)
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
