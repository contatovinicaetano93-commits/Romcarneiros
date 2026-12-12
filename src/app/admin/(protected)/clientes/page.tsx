import { PageHeader } from "@/components/admin/PageHeader";
import { formatDate } from "@/lib/format";
import { ensureStoreReady, listCustomersFromReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  await ensureStoreReady();
  const customers = listCustomersFromReservations();

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Base montada automaticamente a partir das reservas."
      />
      {customers.length === 0 ? (
        <p className="mt-6 text-sm text-ink/60">Nenhum cliente ainda — as reservas alimentam esta lista.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-ink/10 bg-foam">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-ink/50">
              <tr>
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">WhatsApp</th>
                <th className="px-4 py-3 font-medium">Reservas</th>
                <th className="px-4 py-3 font-medium">Última data</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.phone} className="border-b border-ink/5">
                  <td className="px-4 py-3 font-medium text-ink">{customer.name}</td>
                  <td className="px-4 py-3 text-ink/70">{customer.phone}</td>
                  <td className="px-4 py-3 text-ink/70">{customer.reservations}</td>
                  <td className="px-4 py-3 text-ink/70">{formatDate(customer.lastDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
