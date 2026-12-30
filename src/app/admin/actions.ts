"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, hasAdminSession, passwordMatches, sessionToken } from "@/lib/admin-auth";
import { SERVICES } from "@/lib/catalog";
import { reconcileDailyExtract } from "@/lib/payments/extract";
import { syncRedeSalesForDate, todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { parseDurationMinutes, parsePriceBrlToCents } from "@/lib/pricing";
import { cancelReservationById } from "@/lib/cancel-reservation";
import { changeReservationProfessional } from "@/lib/change-professional";
import { markReservationNoShow } from "@/lib/mark-no-show";
import { rescheduleReservation } from "@/lib/reschedule-reservation";
import { formatDate } from "@/lib/format";
import { proveItauDepositPaid } from "@/lib/payments/itau/client";
import { confirmReservationAfterPaidDeposit, ensureRestanteEntry } from "@/lib/payments/reconcile";
import { settleRestanteManually } from "@/lib/payments/settle";
import { pinMatches, PRO_COOKIE, proSessionValue } from "@/lib/pro-auth";
import { allowLoginAttempt, ipFromServerHeaders } from "@/lib/rate-limit";
import {
  deleteLedgerEntry,
  ensureStoreReady,
  getReservation,
  setServicePriceOverride,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { PaymentChannel, PaymentStatus } from "@/lib/types";
import { createWalkInReservation } from "@/lib/walk-in";

export async function signInAdmin(formData: FormData) {
  const given = String(formData.get("password") ?? "");
  const token = sessionToken();
  const nextRaw = String(formData.get("next") ?? "/admin");
  const next = nextRaw.startsWith("/admin") ? nextRaw : "/admin";

  if (!(await allowLoginAttempt(await ipFromServerHeaders()))) {
    redirect(`/admin/login?erro=limite&next=${encodeURIComponent(next)}`);
  }

  if (!token || !passwordMatches(given)) {
    redirect(token ? `/admin/login?erro=1&next=${encodeURIComponent(next)}` : "/admin/login?erro=config");
  }

  const jar = await cookies();
  jar.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  redirect(next);
}

export async function signOutAdmin() {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

export async function completePrepaidReservationAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();
  const reservationId = String(formData.get("reservationId") ?? "").trim();
  const nextRaw = String(formData.get("next") ?? "/admin/reservas").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw.split("?")[0] : "/admin/reservas";

  const result = await settleRestanteManually({ reservationId });
  if (!result.ok) {
    redirect(`${next}?baixa=erro&msg=${encodeURIComponent(result.error ?? "Falha ao concluir")}`);
  }

  revalidatePath("/admin/reservas");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/clientes");
  redirect(next);
}

export async function settleRestanteAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const reservationId = String(formData.get("reservationId") ?? "");
  const amountRaw = String(formData.get("amountBrl") ?? "").trim();
  const nsu = String(formData.get("nsu") ?? "").trim();
  const channelRaw = String(formData.get("channel") ?? "card_machine").trim();
  const channel =
    channelRaw === "pix_rede" || channelRaw === "pix_conta" || channelRaw === "manual"
      ? channelRaw
      : "card_machine";
  const nextRaw = String(formData.get("next") ?? "/admin/caixa").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw.split("?")[0] : "/admin/caixa";

  let amountCents: number | undefined;
  if (amountRaw) {
    const normalized = amountRaw.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) {
      redirect(`${next}?baixa=erro&msg=${encodeURIComponent("Valor inválido")}`);
    }
    amountCents = Math.round(value * 100);
  }

  const result = await settleRestanteManually({
    reservationId,
    amountCents,
    nsu: nsu || undefined,
    channel,
  });

  if (!result.ok) {
    redirect(
      `${next}?baixa=erro&msg=${encodeURIComponent(result.error ?? "Falha na baixa")}`,
    );
  }

  redirect(`${next}?baixa=ok`);
}

export async function importExtractAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const file = formData.get("extract");
  let csvText = String(formData.get("extractText") ?? "").trim();

  if (file && typeof file === "object" && "text" in file && typeof file.text === "function") {
    const uploaded = await file.text();
    if (uploaded.trim()) csvText = uploaded.trim();
  }

  if (!csvText) {
    redirect(`/admin/caixa?extrato=erro&msg=${encodeURIComponent("Cole ou envie o CSV do dia")}`);
  }

  const result = await reconcileDailyExtract(csvText);
  if (!result.ok) {
    redirect(
      `/admin/caixa?extrato=erro&msg=${encodeURIComponent(result.error ?? "Falha na conciliação")}`,
    );
  }

  redirect(
    `/admin/caixa?extrato=ok&matched=${result.matched}&settled=${result.settled}&unmatched=${result.unmatched}`,
  );
}

export async function syncRedeDayAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const dateRaw = String(formData.get("date") ?? "").trim();
  const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : todayIsoSaoPaulo();
  const result = await syncRedeSalesForDate(dateIso);

  if (!result.ok) {
    redirect(
      `/admin/caixa?rede=erro&msg=${encodeURIComponent(result.error ?? "Falha ao sincronizar Rede")}`,
    );
  }

  redirect(
    `/admin/caixa?rede=ok&fetched=${result.fetched}&matched=${result.matched}&settled=${result.settled}&unmatched=${result.unmatched}`,
  );
}

export async function saveServicePricesAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const updates: Array<{
    id: string;
    priceCents: number | null;
    durationMinutes: number | null;
  }> = [];

  for (const service of SERVICES) {
    const priceRaw = String(formData.get(`price_${service.id}`) ?? "").trim();
    const durationRaw = String(formData.get(`duration_${service.id}`) ?? "").trim();
    const priceCents = priceRaw ? parsePriceBrlToCents(priceRaw) : null;
    const durationMinutes = parseDurationMinutes(durationRaw);

    if (priceRaw && priceCents == null) {
      redirect(`/admin/servicos?erro=${encodeURIComponent(`Preço inválido em ${service.name}`)}`);
    }
    if (durationRaw && (!Number.isFinite(durationMinutes) || (durationMinutes ?? 0) <= 0)) {
      redirect(
        `/admin/servicos?erro=${encodeURIComponent(
          `Duração inválida em ${service.name}. Use minutos (ex.: 45) ou 1h / 1:30.`,
        )}`,
      );
    }
    if (durationMinutes != null && durationMinutes > 480) {
      redirect(
        `/admin/servicos?erro=${encodeURIComponent(
          `Duração muito alta em ${service.name} (máx. 480 min).`,
        )}`,
      );
    }

    const normalizedDuration =
      durationMinutes != null && Number.isFinite(durationMinutes)
        ? Math.round(durationMinutes)
        : null;

    updates.push({
      id: service.id,
      priceCents: priceCents === service.priceCents ? null : priceCents,
      durationMinutes:
        normalizedDuration === service.durationMinutes ? null : normalizedDuration,
    });
  }

  try {
    await Promise.all(
      updates.map((update) =>
        setServicePriceOverride(update.id, {
          priceCents: update.priceCents,
          durationMinutes: update.durationMinutes,
        }),
      ),
    );
  } catch (error) {
    console.error("[admin] falha ao salvar catálogo", error);
    redirect(
      `/admin/servicos?erro=${encodeURIComponent(
        "Não foi possível salvar o catálogo. Tente de novo em instantes.",
      )}`,
    );
  }

  revalidatePath("/admin/servicos");
  redirect("/admin/servicos?ok=1");
}

export async function updateLedgerEntryAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const entryId = String(formData.get("entryId") ?? "");
  const statusRaw = String(formData.get("status") ?? "").trim();
  const channelRaw = String(formData.get("channel") ?? "").trim();
  const amountRaw = String(formData.get("amountBrl") ?? "").trim();
  const nsu = String(formData.get("nsu") ?? "").trim();
  const payerNote = String(formData.get("payerNote") ?? "").trim();

  const status = (
    ["pending", "paid", "failed", "refunded", "cancelled"] as PaymentStatus[]
  ).includes(statusRaw as PaymentStatus)
    ? (statusRaw as PaymentStatus)
    : null;

  const channel = (
    ["pix_conta", "pix_rede", "card_machine", "manual", "paypal"] as PaymentChannel[]
  ).includes(channelRaw as PaymentChannel)
    ? (channelRaw as PaymentChannel)
    : null;

  if (!entryId || !status || !channel) {
    redirect(`/admin/caixa?edit=erro&msg=${encodeURIComponent("Dados inválidos")}`);
  }

  let amountCents: number | undefined;
  if (amountRaw) {
    const normalized = amountRaw.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    if (!Number.isFinite(value) || value < 0) {
      redirect(`/admin/caixa?edit=erro&msg=${encodeURIComponent("Valor inválido")}`);
    }
    amountCents = Math.round(value * 100);
  }

  const updated = await updateLedgerStatus(entryId, status, {
    channel,
    amountCents,
    nsu: nsu || null,
    paidAt: status === "paid" ? new Date().toISOString() : null,
  });

  if (!updated) {
    redirect(`/admin/caixa?edit=erro&msg=${encodeURIComponent("Lançamento não encontrado")}`);
  }

  if (payerNote && updated.reservationId) {
    const reservation = getReservation(updated.reservationId);
    if (reservation) {
      const noteLine = `Pagador/cartão: ${payerNote}`;
      const notes = reservation.notes?.includes(noteLine)
        ? reservation.notes
        : [reservation.notes, noteLine].filter(Boolean).join(" · ");
      await updateReservation(updated.reservationId, { notes });
    }
  }

  if (updated.kind === "sinal" && status === "paid" && updated.reservationId) {
    if (updated.channel === "pix_conta" && updated.externalReference) {
      const reservation = getReservation(updated.reservationId);
      const proof = await proveItauDepositPaid(
        updated.externalReference,
        reservation?.depositCents ?? updated.amountCents,
      );
      if (proof.state !== "paid") {
        await updateLedgerStatus(updated.id, "pending", { paidAt: null });
        redirect(
          `/admin/caixa?edit=erro&msg=${encodeURIComponent("O Itaú ainda não confirmou este PIX com o valor do sinal.")}`,
        );
      }
    }
    const confirmed = await confirmReservationAfterPaidDeposit(updated.reservationId, updated.amountCents);
    const reservation = getReservation(updated.reservationId);
    if (confirmed && reservation?.status === "confirmed" && reservation.totalCents != null) {
      await ensureRestanteEntry(reservation.id, reservation.totalCents, updated.amountCents);
    }
  }

  if (updated.kind === "restante" && status === "paid" && updated.reservationId) {
    const reservation = getReservation(updated.reservationId);
    // Não reativa ficha cancelada/no-show ao regravar um restante já pago no Caixa.
    if (reservation?.status === "confirmed") {
      await updateReservation(updated.reservationId, { status: "completed" });
    }
  }

  revalidatePath("/admin/caixa");
  revalidatePath("/admin/insights");
  redirect("/admin/caixa?edit=ok");
}

export async function deleteLedgerEntryAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const entryId = String(formData.get("entryId") ?? "").trim();
  if (!entryId) {
    redirect(`/admin/caixa?edit=erro&msg=${encodeURIComponent("Lançamento inválido")}`);
  }

  const result = await deleteLedgerEntry(entryId);
  if (!result.ok) {
    redirect(`/admin/caixa?edit=erro&msg=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin/caixa");
  revalidatePath("/admin/insights");
  revalidatePath("/admin/clientes");
  redirect("/admin/caixa?edit=apagado");
}

export async function cancelReservationAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  const reservationId = String(formData.get("reservationId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const nextRaw = String(formData.get("next") ?? "/admin/clientes").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw.split("?")[0] : "/admin/clientes";

  const result = await cancelReservationById(reservationId, {
    reason: reason || undefined,
  });

  if (!result.ok) {
    redirect(
      `${next}?cancelar=erro&msg=${encodeURIComponent(result.error)}`,
    );
  }

  revalidatePath("/admin");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/reservas");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/caixa");
  revalidatePath("/admin/insights");
  redirect(
    `${next}?cancelar=ok&cliente=${encodeURIComponent(result.reservation.customerName)}`,
  );
}

export async function createWalkInReservationAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  await ensureStoreReady();

  const nextRaw = String(formData.get("next") ?? "/admin/caixa").trim();
  const [nextPath, nextQuery] = nextRaw.split("?");
  const dia = new URLSearchParams(nextQuery ?? "").get("dia");
  const nextBase =
    nextPath.startsWith("/admin/") || nextPath === "/admin" ? nextPath : "/admin/caixa";
  const next =
    dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${nextBase}?dia=${dia}` : nextBase;

  const customerName = String(formData.get("customerName") ?? "");
  const customerPhone = String(formData.get("customerPhone") ?? "");
  const customerEmail = String(formData.get("customerEmail") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const startTime = String(formData.get("startTime") ?? "").trim();
  const nsu = String(formData.get("nsu") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const serviceIds = formData
    .getAll("serviceIds")
    .map((value) => String(value).trim())
    .filter(Boolean);

  const paymentModeRaw = String(formData.get("paymentMode") ?? "sinal").trim();
  const paymentMode = paymentModeRaw === "integral" ? "integral" : "sinal";

  const channelRaw = String(formData.get("channel") ?? "card_machine").trim();
  const channel: PaymentChannel =
    channelRaw === "pix_rede" || channelRaw === "pix_conta" || channelRaw === "manual"
      ? channelRaw
      : "card_machine";

  const amountRaw = String(
    formData.get(paymentMode === "integral" ? "totalBrl" : "depositBrl") ?? "",
  ).trim();
  let amountCentsOverride: number | undefined;
  if (amountRaw) {
    const normalized = amountRaw.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) {
      redirect(
        `${next}${next.includes("?") ? "&" : "?"}walkin=erro&msg=${encodeURIComponent(
          paymentMode === "integral" ? "Valor total inválido" : "Valor do sinal inválido",
        )}`,
      );
    }
    amountCentsOverride = Math.round(value * 100);
  }

  const nextJoin = next.includes("?") ? "&" : "?";

  /** preferredPro = "svc_escova:pro_alex_mello" (um por preferência). */
  const professionalByService: Record<string, string> = {};
  for (const raw of formData.getAll("preferredPro")) {
    const part = String(raw).trim();
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    const serviceId = part.slice(0, colon).trim();
    const professionalId = part.slice(colon + 1).trim();
    if (serviceId && professionalId) professionalByService[serviceId] = professionalId;
  }

  const result = await createWalkInReservation({
    customerName,
    customerPhone,
    customerEmail: customerEmail || undefined,
    serviceIds,
    date,
    startTime,
    paymentMode,
    channel: paymentMode === "sinal" ? channel : undefined,
    nsu: paymentMode === "sinal" && nsu ? nsu : undefined,
    notes: notes || undefined,
    amountCentsOverride,
    professionalByService,
  });

  if (!result.ok) {
    redirect(`${next}${nextJoin}walkin=erro&msg=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin/caixa");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/reservas");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/insights");
  revalidatePath("/admin/profissionais");

  redirect(
    `${next}${nextJoin}walkin=ok&modo=${result.paymentMode}&cliente=${encodeURIComponent(result.reservation.customerName)}&res=${encodeURIComponent(result.reservation.id)}`,
  );
}

export async function signInProfessional(formData: FormData) {
  const proId = String(formData.get("proId") ?? "").trim();
  const pin = String(formData.get("pin") ?? "").trim();

  if (!(await allowLoginAttempt(await ipFromServerHeaders()))) {
    redirect(`/pro/login?erro=limite&pro=${encodeURIComponent(proId)}`);
  }

  if (!pinMatches(proId, pin)) {
    redirect(`/pro/login?erro=1&pro=${encodeURIComponent(proId)}`);
  }

  const session = proSessionValue(proId);
  if (!session) {
    redirect(`/pro/login?erro=1&pro=${encodeURIComponent(proId)}`);
  }

  const jar = await cookies();
  jar.set(PRO_COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 14,
  });

  redirect(`/pro/${proId}`);
}

export async function signOutProfessional() {
  const jar = await cookies();
  jar.delete(PRO_COOKIE);
  redirect("/pro/login");
}

export async function changeReservationProfessionalAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  const reservationId = String(formData.get("reservationId") ?? "").trim();
  const serviceId = String(formData.get("serviceId") ?? "").trim();
  const professionalId = String(formData.get("professionalId") ?? "").trim();
  const nextRaw = String(formData.get("next") ?? "/admin/reservas").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw : "/admin/reservas";

  const result = await changeReservationProfessional({
    reservationId,
    serviceId,
    professionalId,
  });

  const join = next.includes("?") ? "&" : "?";
  if (!result.ok) {
    redirect(`${next}${join}troca=erro&msg=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin/reservas");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/profissionais");
  redirect(
    `${next}${join}troca=ok&cliente=${encodeURIComponent(result.customerName)}&profissional=${encodeURIComponent(result.professionalName)}`,
  );
}

export async function rescheduleReservationAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  const reservationId = String(formData.get("reservationId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const startTime = String(formData.get("startTime") ?? "").trim();
  const nextRaw = String(formData.get("next") ?? "/admin/reservas").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw : "/admin/reservas";

  const result = await rescheduleReservation({ reservationId, date, startTime });

  const join = next.includes("?") ? "&" : "?";
  if (!result.ok) {
    redirect(`${next}${join}horario=erro&msg=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/reservas");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/caixa");
  revalidatePath("/admin/imprimir");
  revalidatePath("/admin/profissionais");
  const emailParam = result.emailSent
    ? "ok"
    : result.emailNote
      ? result.emailNote
      : "";
  redirect(
    `${next}${join}horario=ok&cliente=${encodeURIComponent(result.customerName)}&novo=${encodeURIComponent(result.startTime)}&novoDia=${encodeURIComponent(formatDate(result.date))}${emailParam ? `&email=${encodeURIComponent(emailParam)}` : ""}`,
  );
}

export async function markNoShowReservationAction(formData: FormData) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login?erro=1");
  }

  const reservationId = String(formData.get("reservationId") ?? "").trim();
  const nextRaw = String(formData.get("next") ?? "/admin/reservas").trim();
  const next =
    nextRaw.startsWith("/admin/") || nextRaw === "/admin" ? nextRaw : "/admin/reservas";
  const join = next.includes("?") ? "&" : "?";

  const result = await markReservationNoShow(reservationId);
  if (!result.ok) {
    redirect(`${next}${join}falta=erro&msg=${encodeURIComponent(result.error)}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/reservas");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/caixa");
  revalidatePath("/admin/insights");
  redirect(
    `${next}${join}falta=ok&cliente=${encodeURIComponent(result.reservation.customerName)}`,
  );
}
