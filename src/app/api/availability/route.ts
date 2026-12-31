import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { bookingTokenFromRequest } from "@/lib/booking-token";
import { assertBookableServiceIds } from "@/lib/catalog";
import {
  isOperationOpenDate,
  isPublicSoldOutDate,
  PUBLIC_SOLD_OUT_MESSAGE,
} from "@/lib/constants";
import { ownUnpaidSiteHoldIds } from "@/lib/own-pending-hold";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import {
  isPublicBookingDatePast,
  isPublicBookingSlotPast,
} from "@/lib/public-booking-window";
import {
  assertProfessionalPreferences,
  listAvailableSlots,
  planReservationAssignments,
  slotAssignmentDrawKey,
  sumServicesDurationMinutes,
} from "@/lib/scheduling";
import { ensureStoreReady, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

/** prefs=svc_escova:pro_alex_mello,svc_mao:pro_samila_santos */
function parsePrefsParam(raw: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw?.trim()) return out;
  for (const part of raw.split(",")) {
    const [serviceId, professionalId] = part.split(":").map((item) => item.trim());
    if (serviceId && professionalId) out[serviceId] = professionalId;
  }
  return out;
}

/**
 * GET /api/availability?date=YYYY-MM-DD&serviceIds=svc_a,svc_b&prefs=svc_a:pro_x
 * Retorna horários livres considerando duração, preferência de profissional e reservas ativas.
 */
export async function GET(request: Request) {
  await ensureStoreReady();

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date")?.trim() ?? "";
  const serviceIds = (searchParams.get("serviceIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const prefsRaw = parsePrefsParam(searchParams.get("prefs"));

  if (!date) {
    return NextResponse.json({ error: "Informe a data" }, { status: 400 });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isOperationOpenDate(date)) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: sumServicesDurationMinutes(serviceIds),
        slots: [],
        error: "Data fora dos dias de atendimento",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // A janela pública vale só para o site. O balcão pede staff=1 e, com sessão
  // do painel, ainda recebe os horários do dia que já começou.
  const staffBooking =
    searchParams.get("staff") === "1" && (await hasAdminSession());

  if (!staffBooking && isPublicBookingDatePast(date)) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: sumServicesDurationMinutes(serviceIds),
        slots: [],
        error: "Esse dia já passou. Escolha outro dia.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!staffBooking && isPublicSoldOutDate(date)) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: sumServicesDurationMinutes(serviceIds),
        slots: [],
        error: PUBLIC_SOLD_OUT_MESSAGE,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  await expireUnpaidDeposits({ date });

  if (serviceIds.length === 0) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: 0,
        slots: [],
        error: "Selecione ao menos um serviço",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const bookable = assertBookableServiceIds(serviceIds);
  if (!bookable.ok) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: 0,
        slots: [],
        error: bookable.error,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const prefs = assertProfessionalPreferences(serviceIds, prefsRaw);
  if (!prefs.ok) {
    return NextResponse.json(
      {
        date,
        serviceIds,
        durationMinutes: sumServicesDurationMinutes(serviceIds),
        slots: [],
        error: prefs.error,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const reservations = listReservations();
  const excludeReservationIds = ownUnpaidSiteHoldIds(
    reservations,
    bookingTokenFromRequest(request),
    request.headers.get("x-rom-booking-phone"),
  );
  const slots = listAvailableSlots({
    date,
    serviceIds,
    reservations,
    preferredByService: prefs.preferredByService,
    excludeReservationIds,
  }).filter((slot) => staffBooking || !isPublicBookingSlotPast(date, slot));

  const slotAssignments: Record<string, ReturnType<typeof planReservationAssignments>> = {};
  for (const slot of slots) {
    slotAssignments[slot] = planReservationAssignments({
      startTime: slot,
      serviceIds,
      reservations,
      date,
      preferredByService: prefs.preferredByService,
      excludeReservationIds,
      drawKey: slotAssignmentDrawKey(date, slot, serviceIds),
    });
  }

  return NextResponse.json(
    {
      date,
      serviceIds,
      preferredByService: prefs.preferredByService,
      durationMinutes: sumServicesDurationMinutes(serviceIds),
      slots,
      slotAssignments,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
