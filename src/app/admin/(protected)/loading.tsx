export default function AdminLoading() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <p className="text-sm font-medium text-ink">Carregando o painel…</p>
      <div className="h-24 animate-pulse rounded-2xl bg-foam" />
      <div className="h-40 animate-pulse rounded-2xl bg-foam" />
      <div className="h-40 animate-pulse rounded-2xl bg-foam" />
    </div>
  );
}
