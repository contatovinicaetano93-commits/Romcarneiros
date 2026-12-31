"use client";

import { useEffect, useMemo, useState } from "react";
import { PixQrCode } from "@/components/site/PixQrCode";
import { SERVICE_CATEGORIES } from "@/lib/catalog";
import { getBrand } from "@/lib/brand";
import {
  isOperationOpenDate,
  isPublicSoldOutDate,
  OPERATION,
  priceMultiplierForDate,
  PUBLIC_SOLD_OUT_MESSAGE,
} from "@/lib/constants";
import { formatBRL, formatDate, todayIsoSaoPaulo } from "@/lib/format";
import type { PricedService } from "@/lib/pricing";
import { getProfessional, professionalsForService } from "@/lib/professionals";
import { expandServiceWindowsFromItems } from "@/lib/service-windows";
import type { ServiceAssignment, ServiceCategory } from "@/lib/types";

const DEFAULT_DURATION_BY_CATEGORY: Record<ServiceCategory, number> = {
  cabelo: 60,
  barbearia: 45,
  rosto: 75,
  unhas: 60,
};

type DepositResult = {
  reservationId: string;
  paymentUrl: string | null;
  amountCents: number;
  live: boolean;
  externalReference: string;
  pixExpiresAt?: string | null;
  holdExpiresAt?: string | null;
};

type ReserveFormProps = {
  /** Catálogo com overrides do admin (preço/duração). */
  services: PricedService[];
};

const BOOKING_TOKEN_STORAGE_KEY = "rom_booking_token";

function bookingToken(): string {
  const existing = window.localStorage.getItem(BOOKING_TOKEN_STORAGE_KEY)?.trim() ?? "";
  if (/^[a-f0-9]{32,128}$/i.test(existing)) return existing.toLowerCase();
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  const created = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, created);
  return created;
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function buildReservationWhatsappText({
  customerName,
  customerPhone,
  date,
  time,
  serviceNames,
  depositCents,
  paymentConfirmed,
  professionals,
}: {
  customerName: string;
  customerPhone: string;
  date: string;
  time: string;
  serviceNames: string;
  depositCents?: number | null;
  paymentConfirmed: boolean;
  professionals?: string;
}) {
  const when = `${formatDate(date)} às ${time}`;
  const depositLine =
    depositCents != null && depositCents > 0
      ? `\nSinal: ${formatBRL(depositCents)}`
      : "";
  const professionalLine = professionals ? `\nProfissional: ${professionals}` : "";

  if (paymentConfirmed) {
    return [
      `Olá! Sou ${customerName}.`,
      "Minha reserva no Rom Carneiros já está confirmada pelo pagamento do sinal.",
      "",
      `Nome: ${customerName}`,
      `Telefone: ${customerPhone}`,
      `Data: ${when}`,
      `Serviços: ${serviceNames}${professionalLine}${depositLine}`,
      "",
      "Escrevo só se precisar de ajuda. A confirmação não depende desta mensagem.",
    ].join("\n");
  }

  return [
    `Olá! Sou ${customerName}.`,
    "Preciso de ajuda com uma pré-reserva no Rom Carneiros. Ainda não paguei o sinal, então o horário não está confirmado.",
    "",
    `Nome: ${customerName}`,
    `Telefone: ${customerPhone}`,
    `Data: ${when}`,
    `Serviços: ${serviceNames}${depositLine}`,
  ].join("\n");
}

export function ReserveForm({ services }: ReserveFormProps) {
  const brand = getBrand();
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsDurationMinutes, setSlotsDurationMinutes] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deposit, setDeposit] = useState<DepositResult | null>(null);
  const [assignments, setAssignments] = useState<ServiceAssignment[]>([]);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [paidAt, setPaidAt] = useState<string | null>(null);
  const [waitingPayment, setWaitingPayment] = useState(false);
  const [dateHint, setDateHint] = useState<string | null>(null);
  /** Preferência por serviço — string vazia = equipe escolhe. */
  const [proByService, setProByService] = useState<Record<string, string>>({});
  const [slotAssignments, setSlotAssignments] = useState<Record<string, ServiceAssignment[]>>({});
  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);
  const [pendingReplace, setPendingReplace] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const selectedServices = useMemo(
    () => services.filter((s) => selected.includes(s.id)),
    [selected, services],
  );

  const preferredByService = useMemo(() => {
    const out: Record<string, string> = {};
    for (const service of selectedServices) {
      const proId = proByService[service.id]?.trim();
      if (proId) out[service.id] = proId;
    }
    return out;
  }, [proByService, selectedServices]);

  const prefsQuery = useMemo(() => {
    return Object.entries(preferredByService)
      .map(([serviceId, professionalId]) => `${serviceId}:${professionalId}`)
      .join(",");
  }, [preferredByService]);

  const multiplier = priceMultiplierForDate(date);
  const estimateCents = useMemo(() => {
    if (selectedServices.length === 0) return null;
    if (selectedServices.some((s) => s.priceCents == null)) return null;
    const base = selectedServices.reduce((sum, s) => sum + (s.priceCents ?? 0), 0);
    return Math.round(base * multiplier);
  }, [selectedServices, multiplier]);

  const estimateDepositCents =
    estimateCents == null
      ? null
      : Math.round((estimateCents * OPERATION.depositPercent) / 100);

  const serviceTimeline = useMemo(() => {
    if (!time || selectedServices.length === 0) return [];
    return expandServiceWindowsFromItems(
      time,
      selectedServices.map((service) => ({
        id: service.id,
        name: service.name,
        durationMinutes:
          service.durationMinutes != null && service.durationMinutes > 0
            ? service.durationMinutes
            : (DEFAULT_DURATION_BY_CATEGORY[service.category] ?? 60),
        priceCents: service.priceCents,
      })),
    );
  }, [time, selectedServices]);

  useEffect(() => {
    if (!date || selected.length === 0 || !isOperationOpenDate(date) || isPublicSoldOutDate(date)) {
      setAvailableSlots([]);
      setSlotsDurationMinutes(null);
      setTime("");
      setSlotsLoading(false);
      return;
    }

    let cancelled = false;
    setSlotsLoading(true);

    async function loadSlots() {
      try {
        const params = new URLSearchParams({
          date,
          serviceIds: selected.join(","),
        });
        if (prefsQuery) params.set("prefs", prefsQuery);
        const headers: Record<string, string> = { "x-rom-booking-token": bookingToken() };
        if (phone.replace(/\D/g, "").length >= 8) headers["x-rom-booking-phone"] = phone;
        const response = await fetch(`/api/availability?${params.toString()}`, {
          cache: "no-store",
          headers,
        });
        const json = (await response.json().catch(() => null)) as {
          slots?: string[];
          durationMinutes?: number;
          slotAssignments?: Record<string, ServiceAssignment[]>;
          error?: string;
        } | null;
        if (cancelled) return;

        const slots = Array.isArray(json?.slots) ? json.slots : [];
        setAvailableSlots(slots);
        setSlotAssignments(json?.slotAssignments ?? {});
        setSlotsDurationMinutes(
          typeof json?.durationMinutes === "number" ? json.durationMinutes : null,
        );
        setTime((current) => (current && slots.includes(current) ? current : slots[0] ?? ""));
      } catch {
        if (!cancelled) {
          setAvailableSlots([]);
          setTime("");
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    }

    void loadSlots();
    return () => {
      cancelled = true;
    };
  }, [date, phone, selected, prefsQuery]);

  useEffect(() => {
    if (!deposit?.reservationId || paymentConfirmed || !deposit.paymentUrl) return;

    setWaitingPayment(true);
    let cancelled = false;
    let attempts = 0;

    async function poll() {
      attempts += 1;
      try {
        const response = await fetch(
          `/api/reservations/${encodeURIComponent(deposit!.reservationId)}/deposit-status`,
          { cache: "no-store" },
        );
        const json = (await response.json().catch(() => null)) as {
          confirmed?: boolean;
          expired?: boolean;
          paidUnconfirmed?: boolean;
          amountMismatch?: boolean;
          bankCheck?: "paid" | "unpaid" | "unknown" | "short" | "skipped";
          pixExpiresAt?: string | null;
          deposit?: { paidAt?: string | null; amountCents?: number };
        } | null;
        if (json?.pixExpiresAt) {
          setDeposit((prev) => (prev ? { ...prev, pixExpiresAt: json.pixExpiresAt } : prev));
        }

        if (cancelled) return;
        if (json?.amountMismatch) {
          setError(
            "O banco informou um valor diferente do sinal. A reserva ainda não foi confirmada. Fale no WhatsApp para a equipe conferir.",
          );
        } else if (json?.paidUnconfirmed) {
          setError(
            "O PIX caiu, mas o horário não pôde ser confirmado. A equipe já foi avisada e vai falar com você.",
          );
        } else if (json?.bankCheck === "unknown") {
          setError("Ainda estamos consultando o banco. Não feche esta página.");
        } else if (json && !json.confirmed && !json.expired) {
          setError(null);
        }
        if (json?.expired) {
          setWaitingPayment(false);
          setDeposit(null);
          setError(
            "O pagamento do sinal não foi concluído a tempo. O horário foi liberado — reserve de novo se ainda quiser.",
          );
          return;
        }
        if (json?.confirmed) {
          setError(null);
          const paidCents =
            typeof json.deposit?.amountCents === "number"
              ? json.deposit.amountCents
              : deposit!.amountCents;
          setPaymentConfirmed(true);
          setWaitingPayment(false);
          setPaidAt(json.deposit?.paidAt ?? new Date().toISOString());
          if (typeof json.deposit?.amountCents === "number") {
            setDeposit((prev) =>
              prev ? { ...prev, amountCents: json.deposit!.amountCents as number } : prev,
            );
          }
          const serviceNames = selectedServices.map((s) => s.name).join(", ");
          const confirmedText = buildReservationWhatsappText({
            customerName: name,
            customerPhone: phone,
            date,
            time,
            serviceNames,
            depositCents: paidCents,
            paymentConfirmed: true,
            professionals: assignments
              .map((assignment) => getProfessional(assignment.professionalId)?.name ?? "")
              .filter(Boolean)
              .join(", "),
          });
          setWhatsappUrl(
            `https://wa.me/${brand.whatsappE164}?text=${encodeURIComponent(confirmedText)}`,
          );
          return;
        }
      } catch {
        // Mantém polling — falha de rede temporária.
      }

      // Cobre a janela do PIX (1h). O webhook do Itaú não chega na Vercel.
      if (!cancelled && attempts < 900) {
        const delay = attempts < 100 ? 2500 : 5000;
        window.setTimeout(poll, delay);
      } else if (!cancelled) {
        setWaitingPayment(false);
        setError(
          "Ainda não deu para confirmar o pagamento. Mantenha o comprovante e fale no WhatsApp se o valor já saiu da conta.",
        );
      }
    }

    const timer = window.setTimeout(poll, 1500);
    const onVisible = () => {
      if (document.visibilityState === "visible" && !cancelled) void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [assignments, brand.whatsappE164, date, deposit, name, paymentConfirmed, phone, selectedServices, time]);

  useEffect(() => {
    if (!deposit?.pixExpiresAt || paymentConfirmed) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deposit?.pixExpiresAt, paymentConfirmed]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setProByService((current) => {
        const cleaned: Record<string, string> = {};
        for (const serviceId of next) {
          if (current[serviceId]) cleaned[serviceId] = current[serviceId];
        }
        return cleaned;
      });
      return next;
    });
  }

  function setProfessionalForService(serviceId: string, professionalId: string) {
    setProByService((prev) => {
      const next = { ...prev };
      if (!professionalId) {
        delete next[serviceId];
      } else {
        next[serviceId] = professionalId;
      }
      return next;
    });
  }

  function applyDateSelection(next: string) {
    if (!next) {
      setDateHint(null);
      setDate("");
      return;
    }
    if (!isOperationOpenDate(next)) {
      setDate("");
      setTime("");
      const closed = (OPERATION.closedDates as readonly string[]).includes(next);
      setDateHint(
        closed
          ? `${formatDate(next)} estamos fechados. Escolha outro dia (26/12 a 02/01, exceto 1º).`
          : "Data fora dos dias de atendimento.",
      );
      return;
    }
    if (next < todayIsoSaoPaulo()) {
      setDate("");
      setTime("");
      setDateHint("Esse dia já passou. Escolha outro dia.");
      return;
    }
    if (isPublicSoldOutDate(next)) {
      setDateHint(`${formatDate(next)} está esgotado no site. Escolha outro dia.`);
      setError(null);
      setDate(next);
      setTime("");
      return;
    }
    setDateHint(null);
    setError(null);
    setDate(next);
  }

  async function onSubmit(
    e: React.FormEvent,
    confirms: { duplicate?: boolean; replace?: boolean } = {},
  ) {
    e.preventDefault();
    if (!name || !phone || !email || !date || !time || selected.length === 0 || sending) return;

    if (!isOperationOpenDate(date)) {
      setError("Atendimento de 26/12 a 02/01, exceto 01/01 (fechado).");
      return;
    }

    if (isPublicSoldOutDate(date)) {
      setError(PUBLIC_SOLD_OUT_MESSAGE);
      return;
    }

    if (!availableSlots.includes(time)) {
      setError("Escolha um horário disponível na lista.");
      return;
    }

    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Informe um e-mail válido para receber a confirmação.");
      return;
    }

    setSending(true);
    setError(null);
    setDuplicateMessage(null);
    setPaymentConfirmed(false);
    setPaidAt(null);
    setAssignments([]);

    const token = bookingToken();
    const payload = {
      customerName: name,
      customerPhone: phone,
      customerEmail: normalizedEmail,
      serviceIds: selected,
      date,
      startTime: time,
      professionalByService: preferredByService,
      bookingToken: token,
      confirmDuplicate: Boolean(confirms.duplicate),
      confirmReplace: Boolean(confirms.replace),
    };

    const serviceNames = selectedServices.map((s) => s.name).join(", ");
    const text = buildReservationWhatsappText({
      customerName: name,
      customerPhone: phone,
      date,
      time,
      serviceNames,
      depositCents: estimateDepositCents,
      paymentConfirmed: false,
    });
    const nextWhatsappUrl = `https://wa.me/${brand.whatsappE164}?text=${encodeURIComponent(text)}`;
    setWhatsappUrl(nextWhatsappUrl);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-rom-booking-token": token,
        },
        body: JSON.stringify(payload),
      });
      const json = (await response.json().catch(() => null)) as {
        error?: string;
        needsConfirm?: boolean;
        confirmReplace?: boolean;
        message?: string;
        reservation?: { id?: string; assignments?: ServiceAssignment[] };
        deposit?: Omit<DepositResult, "reservationId"> & { reservationId?: string };
      } | null;

      if (json?.needsConfirm && json.message) {
        setDuplicateMessage(json.message);
        setPendingReplace(Boolean(json.confirmReplace));
        setSending(false);
        return;
      }

      if (!response.ok || !json?.deposit) {
        setError(json?.error || "Não foi possível registrar a reserva. Fale no WhatsApp.");
        setSending(false);
        return;
      }

      const reservationId = json.deposit.reservationId || json.reservation?.id;
      if (!reservationId) {
        setError("Reserva criada sem identificador. Fale no WhatsApp.");
        setSending(false);
        return;
      }

      setAssignments(
        Array.isArray(json.reservation?.assignments) ? json.reservation.assignments : [],
      );
      if (!json.deposit.paymentUrl || !json.deposit.live) {
        setError(
          json.error ||
            "Não foi possível gerar o PIX agora. Tente de novo em instantes ou fale no WhatsApp.",
        );
        setSending(false);
        return;
      }

      setDeposit({
        reservationId,
        paymentUrl: json.deposit.paymentUrl,
        amountCents: json.deposit.amountCents,
        live: json.deposit.live,
        externalReference: json.deposit.externalReference,
        pixExpiresAt: json.deposit.pixExpiresAt,
        holdExpiresAt: json.deposit.holdExpiresAt,
      });
    } catch {
      setError("Falha de conexão. Tente de novo ou fale no WhatsApp.");
    } finally {
      setSending(false);
    }
  }

  function formatPaidAt(iso: string | null): string {
    if (!iso) return "";
    try {
      return new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  if (paymentConfirmed && deposit) {
    return (
      <div className="space-y-5 rounded-2xl bg-foam p-6 shadow-sm md:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-olive text-2xl font-bold text-foam">
            ✓
          </span>
          <h2 className="mt-4 font-sans text-2xl font-bold text-ink">Reserva confirmada</h2>
          <p className="mt-2 max-w-sm text-sm text-ink/70">
            Seu sinal foi pago e o horário já está garantido
            {email.trim() ? ` — enviamos a confirmação para ${email.trim()}` : ""}. Não precisa fazer
            mais nada.
          </p>
        </div>

        <div className="rounded-2xl border border-ink/10 bg-mist px-4 py-4 text-sm text-ink">
          <p>
            <span className="text-ink/50">Sinal pago</span>
            <br />
            <strong>{formatBRL(deposit.amountCents)} via Pix</strong>
          </p>
          <p className="mt-3">
            <span className="text-ink/50">Para</span>
            <br />
            <strong>Rom Carneiros</strong>
          </p>
          {paidAt ? (
            <p className="mt-3">
              <span className="text-ink/50">Pago em</span>
              <br />
              <strong>{formatPaidAt(paidAt)}</strong>
            </p>
          ) : null}
        </div>

        <div className="space-y-2 text-center">
          <a
            href={whatsappUrl || `https://wa.me/${brand.whatsappE164}`}
            className="inline-flex w-full items-center justify-center rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold text-ink transition hover:border-olive/40"
            target="_blank"
            rel="noreferrer"
          >
            Falar no WhatsApp se precisar de ajuda
          </a>
          <p className="text-xs text-ink/50">
            A reserva já está confirmada pelo pagamento. A mensagem no WhatsApp não confirma nada.
          </p>
          {assignments.length > 0 ? (
            <ul className="rounded-xl border border-ink/10 bg-mist px-3 py-2 text-left text-xs text-ink">
              {assignments.map((assignment) => {
                const service = services.find((item) => item.id === assignment.serviceId);
                const pro = getProfessional(assignment.professionalId);
                return (
                  <li key={`${assignment.serviceId}-${assignment.startTime}`}>
                    {service?.name ?? assignment.serviceId}: {pro?.name ?? "Equipe"}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8 rounded-2xl bg-foam p-6 shadow-sm md:p-8">
      <div>
        <h2 className="font-sans text-xl font-semibold text-ink">1. Escolha os serviços</h2>
        <p className="mt-2 text-xs text-ink/50">
          No dia 31/12 os serviços têm acréscimo de 20%.
        </p>
        <div className="mt-4 space-y-6">
          {SERVICE_CATEGORIES.map((category) => (
            <div key={category.id}>
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-olive">
                {category.label}
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {services.filter((s) => s.category === category.id).map((service) => {
                  const active = selected.includes(service.id);
                  const shownCents =
                    service.priceCents == null
                      ? null
                      : Math.round(service.priceCents * multiplier);
                  return (
                    <li key={service.id}>
                      <button
                        type="button"
                        onClick={() => toggle(service.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm transition ${
                          active
                            ? "border-olive bg-olive/10 text-ink"
                            : "border-ink/10 bg-mist text-ink/80 hover:border-olive/40"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            active ? "bg-olive" : "bg-ink/20"
                          }`}
                        />
                        <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
                          <span className="truncate">{service.name}</span>
                          {shownCents != null ? (
                            <span className="shrink-0 text-xs text-ink/55">
                              {formatBRL(shownCents)}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {selectedServices.length > 0 ? (
        <div>
          <h2 className="font-sans text-xl font-semibold text-ink">2. Escolha quem te atende</h2>
          <p className="mt-2 text-xs text-ink/50">
            Opcional — se não escolher, a equipe encaixa quem estiver livre.
          </p>
          <ul className="mt-4 space-y-3">
            {selectedServices.map((service) => {
              const options = professionalsForService(service.id);
              return (
                <li
                  key={service.id}
                  className="rounded-xl border border-ink/10 bg-mist/70 px-3 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4"
                >
                  <p className="text-sm font-medium text-ink">{service.name}</p>
                  <label className="mt-2 block text-sm sm:mt-0 sm:min-w-[14rem]">
                    <span className="sr-only">Profissional para {service.name}</span>
                    <select
                      value={proByService[service.id] ?? ""}
                      onChange={(e) => setProfessionalForService(service.id, e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-foam px-3 py-2.5 text-sm text-ink outline-none ring-olive focus:ring-2"
                    >
                      <option value="">Sem preferência</option>
                      {options.map((pro) => (
                        <option key={pro.id} value={pro.id}>
                          {pro.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="font-sans text-xl font-semibold text-ink">3. Seus dados e horário</h2>
        </div>
        <label className="block text-sm">
          <span className="text-ink/60">Nome</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-ink/60">WhatsApp</span>
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-ink/60">E-mail</span>
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="para confirmação da reserva"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-ink/60">Data</span>
          <input
            required
            type="date"
            min={
              todayIsoSaoPaulo() > OPERATION.startDate
                ? todayIsoSaoPaulo()
                : OPERATION.startDate
            }
            max={OPERATION.endDate}
            value={date}
            onInput={(e) => applyDateSelection((e.target as HTMLInputElement).value)}
            onChange={(e) => applyDateSelection(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
          <span className="mt-1 block text-xs text-ink/45">
            26/12 a 02/01 · 31/12 esgotado no site · fechado em 01/01
            {priceMultiplierForDate(date) > 1
              ? ` · ${formatDate(date)} com acréscimo de 20%`
              : ""}
          </span>
          {dateHint ? <span className="mt-1 block text-xs text-coral">{dateHint}</span> : null}
        </label>
        <div className="block text-sm sm:col-span-2">
          <span className="text-ink/60">Horário de início</span>
          {slotsLoading ? (
            <p className="mt-2 text-sm text-ink/45">Buscando horários livres…</p>
          ) : !date || selected.length === 0 ? (
            <p className="mt-2 text-sm text-ink/45">Escolha serviços e data para ver a grade.</p>
          ) : isPublicSoldOutDate(date) ? (
            <p className="mt-2 text-sm text-coral">
              {PUBLIC_SOLD_OUT_MESSAGE} Escolha 02/01.
            </p>
          ) : availableSlots.length === 0 ? (
            <p className="mt-2 text-sm text-coral">
              Neste dia não há horário disponível para esses serviços juntos. Escolha outra data ou
              outros serviços.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {availableSlots.map((slot) => {
                const active = time === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTime(slot)}
                    className={`relative z-10 min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
                      active
                        ? "cta-green"
                        : "border border-ink/15 bg-mist text-ink hover:border-olive/40"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          )}
          {/* Horário controlado pelo estado; submit via JSON no onSubmit. */}
          <input type="hidden" value={time} readOnly aria-hidden tabIndex={-1} />
          {slotsDurationMinutes != null && selected.length > 0 ? (
            <span className="mt-2 block text-xs text-ink/45">
              Mostramos só horários em que dá para fazer todos os seus serviços sem conflito —
              cerca de {slotsDurationMinutes} min no total.
            </span>
          ) : null}
        </div>
      </div>

      {serviceTimeline.length > 0 ? (
        <div className="rounded-2xl border border-olive/20 bg-olive/5 px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-olive">
            Seu atendimento
          </p>
          <ul className="mt-2 space-y-1.5">
            {serviceTimeline.map((window) => (
              <li
                key={`${window.serviceId}-${window.startTime}`}
                className="flex flex-wrap items-baseline justify-between gap-2 text-ink/80"
              >
                <span>{window.name}</span>
                <span className="text-xs text-ink/55">
                  {window.startTime}–{window.endTime}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink/50">
            {Object.keys(preferredByService).length > 0
              ? "Mantemos sua preferência de profissional sempre que o horário permitir."
              : "Se você não escolheu profissional, a equipe define quem está livre."}{" "}
            O horário só fica confirmado depois do PIX. Antes disso é uma pré-reserva.
          </p>
          {time && (slotAssignments[time]?.length ?? 0) > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-ink">
              {slotAssignments[time].map((assignment) => {
                const service = services.find((item) => item.id === assignment.serviceId);
                const pro = getProfessional(assignment.professionalId);
                return (
                  <li key={`${assignment.serviceId}-${assignment.startTime}`}>
                    {service?.name ?? assignment.serviceId}:{" "}
                    <strong>{pro?.name ?? "Equipe"}</strong>
                    {preferredByService[assignment.serviceId]
                      ? " (sua escolha)"
                      : " (sem preferência)"}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {estimateCents != null && estimateDepositCents != null ? (
        <p className="text-sm text-ink/70">
          Total estimado: <strong>{formatBRL(estimateCents)}</strong>
          {multiplier > 1 ? " (já com +20% do dia 31/12)" : ""} · sinal{" "}
          {OPERATION.depositPercent}%: <strong>{formatBRL(estimateDepositCents)}</strong>
        </p>
      ) : null}

      <p className="text-xs leading-relaxed text-ink/45">{OPERATION.lateToleranceNote}</p>

      <div className="sticky bottom-3 z-20 -mx-2 rounded-2xl border border-ink/10 bg-foam/95 p-3 shadow-sm backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
        <button
          type="submit"
          disabled={
            selected.length === 0 ||
            !date ||
            !time ||
            slotsLoading ||
            availableSlots.length === 0 ||
            sending ||
            Boolean(deposit?.paymentUrl)
          }
          className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? "Registrando…" : `Continuar com sinal de ${OPERATION.depositPercent}%`}
        </button>
      </div>

      {duplicateMessage ? (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink">
          <p className="font-medium">Confira antes de continuar</p>
          <p>{duplicateMessage}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="cta-green rounded-full px-4 py-2 text-xs font-semibold"
              onClick={(event) =>
                void onSubmit(event, { duplicate: true, replace: pendingReplace || true })
              }
            >
              Sim, quero fazer esta reserva
            </button>
            <button
              type="button"
              className="rounded-full border border-ink/15 px-4 py-2 text-xs font-semibold"
              onClick={() => setDuplicateMessage(null)}
            >
              Voltar
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-center text-sm text-coral">{error}</p> : null}

      {deposit ? (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink">
          <p className="font-medium">Pré-reserva — ainda não está confirmada.</p>
          <p className="text-ink/70">
            O horário fica separado enquanto você paga. A reserva só entra na agenda depois que o
            banco confirmar o PIX. Mensagem no WhatsApp não confirma o pagamento.
          </p>
          {deposit.pixExpiresAt ? (
            <p className="text-sm font-semibold text-ink">
              {Date.parse(deposit.pixExpiresAt) > nowMs
                ? `Pague o PIX em ${formatCountdown(Date.parse(deposit.pixExpiresAt) - nowMs)}.`
                : "O prazo do PIX acabou. Ainda estamos conferindo o banco — não pague de novo."}
            </p>
          ) : null}
          {assignments.length > 0 ? (
            <ul className="space-y-1.5 rounded-xl border border-ink/10 bg-foam/80 px-3 py-2 text-xs">
              {assignments.map((assignment) => {
                const service = services.find((item) => item.id === assignment.serviceId);
                const pro = getProfessional(assignment.professionalId);
                return (
                  <li
                    key={`${assignment.serviceId}-${assignment.startTime}`}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium text-ink">{service?.name ?? assignment.serviceId}</span>
                      <span className="text-ink/55">
                        {" "}
                        · {pro?.name ?? "Equipe"}
                      </span>
                    </span>
                    <span className="text-ink/50">
                      {assignment.startTime}–{assignment.endTime}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {deposit.amountCents > 0 ? (
            <p>
              Sinal: <strong>{formatBRL(deposit.amountCents)}</strong>
              {deposit.live ? "" : " (PIX ao vivo assim que a API Itaú estiver ligada)."}
            </p>
          ) : (
            <p>
              Os preços ainda estão sendo definidos no catálogo — confirme o sinal com a operação no
              WhatsApp.
            </p>
          )}
          {deposit.paymentUrl ? (
            <div className="space-y-3">
              <PixQrCode payload={deposit.paymentUrl} />
              <div className="space-y-2">
                <p className="text-ink/60">Ou use o PIX copia e cola</p>
                <textarea
                  readOnly
                  value={deposit.paymentUrl}
                  className="w-full rounded-xl border border-ink/10 bg-mist px-3 py-2 font-mono text-xs"
                  rows={4}
                />
                <button
                  type="button"
                  className="rounded-full border border-ink/15 px-4 py-2 text-xs font-semibold"
                  onClick={() => navigator.clipboard.writeText(deposit.paymentUrl || "")}
                >
                  Copiar PIX
                </button>
              </div>
              <p className="text-xs text-ink/55">
                {waitingPayment
                  ? "Aguardando confirmação do pagamento…"
                  : "Pague o PIX. A confirmação aparece aqui assim que o banco liquidar."}
              </p>
            </div>
          ) : (
            <a
              href={whatsappUrl}
              className="inline-flex rounded-full bg-sea px-4 py-2 text-xs font-semibold text-foam"
              target="_blank"
              rel="noreferrer"
            >
              Pedir ajuda no WhatsApp ({brand.whatsappDisplay})
            </a>
          )}
          {deposit.paymentUrl ? (
            <a
              href={whatsappUrl}
              className="inline-flex text-xs font-semibold text-ink underline"
              target="_blank"
              rel="noreferrer"
            >
              Preciso de ajuda no WhatsApp
            </a>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
