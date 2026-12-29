import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { rescheduleOptionsFor } from "@/lib/reschedule-reservation";
import { ensureStoreReady, getReservation, listReservations } from "@/lib/store";

export async function GET(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  await ensureStoreReady();
  const reservationId = new URL(request.url).searchParams.get("reservationId")?.trim() ?? "";
  if (!reservationId) {
    return NextResponse.json({ error: "Reserva não informada." }, { status: 400 });
  }

  const reservation = getReservation(reservationId);
  if (!reservation) {
    return NextResponse.json({ error: "Reserva não encontrada." }, { status: 404 });
  }

  const options = rescheduleOptionsFor(reservation, listReservations());
  if (!options) {
    return NextResponse.json({ error: "Esta reserva não permite ajustar o agendamento." }, { status: 400 });
  }

  return NextResponse.json(options, { headers: { "Cache-Control": "no-store" } });
}
