import { CustomerExpandable } from "@/components/admin/CustomerExpandable";
import { PageHeader } from "@/components/admin/PageHeader";
import { buildReservationDetail } from "@/lib/reservation-detail";
import {
  ensureStoreReady,
  listCustomersFromReservations,
  listReservationsByPhone,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  await ensureStoreReady();
  const customers = listCustomersFromReservations();

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Base montada a partir das reservas. Toque no cliente para ver cada pedido, serviços, horários e o que falta pagar."
      />
      {customers.length === 0 ? (
        <p className="mt-6 text-sm text-ink/60">
          Nenhum cliente ainda — as reservas alimentam esta lista.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {customers.map((customer) => {
            const reservations = listReservationsByPhone(customer.phone).map((reservation) =>
              buildReservationDetail(reservation),
            );
            return (
              <li key={customer.phone}>
                <CustomerExpandable
                  name={customer.name}
                  phone={customer.phone}
                  reservationsCount={customer.reservations}
                  lastDate={customer.lastDate}
                  reservations={reservations}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
