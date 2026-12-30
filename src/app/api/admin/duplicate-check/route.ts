import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { findDuplicateWarning } from "@/lib/duplicate-warning";
import { ensureStoreReady, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Aviso de provável duplicata para a equipe. Não cria reserva. */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  await ensureStoreReady();
  const body = (await request.json().catch(() => null)) as {
    customerName?: string;
    customerPhone?: string;
    date?: string;
    startTime?: string;
    serviceIds?: string[];
  } | null;

  if (!body?.customerName || !body.customerPhone || !body.date || !body.startTime || !body.serviceIds?.length) {
    return NextResponse.json({ warning: null }, { headers: { "Cache-Control": "no-store" } });
  }

  const warning = findDuplicateWarning({
    name: body.customerName,
    phone: body.customerPhone,
    date: body.date,
    startTime: body.startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    audience: "staff",
  });

  return NextResponse.json(
    { warning },
    { headers: { "Cache-Control": "no-store" } },
  );
}
