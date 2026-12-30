import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  LEGACY_PENDING_DEPOSIT_HOLD_MS,
  pendingDepositHoldMs,
  SITE_PIX_EXPIRATION_SECONDS,
  STAFF_PIX_EXPIRATION_SECONDS,
} from "../src/lib/booking-hold";
import { hashBookingToken } from "../src/lib/booking-token";
import { findDuplicateWarning } from "../src/lib/duplicate-warning";
import {
  ownOverlappingHoldIds,
  ownUnpaidSiteHoldIds,
  REPLACE_HOLD_MESSAGE,
} from "../src/lib/own-pending-hold";
import { preferenceLabelForService, preferenceRecordFromChoice } from "../src/lib/preference-label";
import {
  isUnpaidDepositExpired,
  isUnpaidDepositNoticeReady,
} from "../src/lib/payments/expire-deposit";
import {
  assertSlotAvailable,
  listAvailableSlots,
  planReservationAssignments,
  reservationHoldsSlot,
  slotAssignmentDrawKey,
} from "../src/lib/scheduling";
import { confirmReservationAfterPaidDeposit } from "../src/lib/payments/reconcile";
import { releaseOwnUnpaidHolds } from "../src/lib/replace-own-holds";
import { addLedgerEntry, addReservation, getReservation } from "../src/lib/store";
import type { LedgerEntry, Reservation } from "../src/lib/types";

const TOKEN = "a".repeat(48);
const OTHER_TOKEN = "b".repeat(48);

function resetStore() {
  globalThis.__romStore = {
    reservations: [],
    ledger: [],
    servicePrices: {},
    hydrated: true,
    hydrateChain: Promise.resolve(),
  };
}

function reservation(partial: Partial<Reservation> & Pick<Reservation, "id">): Reservation {
  return {
    customerName: "Cliente Teste",
    customerPhone: "11900000001",
    customerEmail: "teste@example.com",
    serviceIds: ["svc_maquiagem-social"],
    date: "2026-12-30",
    startTime: "16:00",
    status: "pending_deposit",
    depositCents: 22500,
    totalCents: 75000,
    createdAt: new Date().toISOString(),
    assignments: [
      {
        serviceId: "svc_maquiagem-social",
        professionalId: "pro_gisele_faglioni",
        startTime: "16:00",
        endTime: "17:00",
      },
    ],
    depositExternalReference: `${partial.id}SINAL`,
    bookingTokenHash: hashBookingToken(TOKEN),
    pixExpirationSeconds: SITE_PIX_EXPIRATION_SECONDS,
    professionalPreferenceByService: { "svc_maquiagem-social": "pro_gisele_faglioni" },
    ...partial,
  };
}

function ledger(reservationId: string, status: LedgerEntry["status"] = "pending"): LedgerEntry {
  return {
    id: `led_${reservationId}`,
    reservationId,
    kind: "sinal",
    channel: "pix_conta",
    status,
    amountCents: 22500,
    externalReference: `${reservationId}SINAL`,
    providerPaymentId: null,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: new Date().toISOString(),
  };
}

describe("pré-reserva e hold próprio", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    resetStore();
  });

  it("ficha nova segura o horário por 15 min + folga; ficha antiga segue 2h", () => {
    const fresh = reservation({ id: "res_nova" });
    const legacy = reservation({ id: "res_antiga", pixExpirationSeconds: undefined });
    const staff = reservation({
      id: "res_encaixe",
      pixExpirationSeconds: STAFF_PIX_EXPIRATION_SECONDS,
    });
    assert.equal(pendingDepositHoldMs(fresh), 30 * 60 * 1000);
    assert.equal(pendingDepositHoldMs(legacy), LEGACY_PENDING_DEPOSIT_HOLD_MS);
    assert.equal(pendingDepositHoldMs(staff), LEGACY_PENDING_DEPOSIT_HOLD_MS);
  });

  it("não libera ficha antiga antes do prazo antigo", async () => {
    const createdAt = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const legacy = reservation({
      id: "res_antiga",
      pixExpirationSeconds: undefined,
      createdAt,
    });
    await addReservation(legacy);
    await addLedgerEntry(ledger(legacy.id));
    assert.equal(reservationHoldsSlot(legacy), true);
    assert.equal(isUnpaidDepositExpired(legacy), false);
  });

  it("ficha nova expira o PIX em 15 min e só avisa depois da folga", async () => {
    const createdAt = new Date(Date.now() - 16 * 60 * 1000).toISOString();
    const fresh = reservation({ id: "res_nova", createdAt });
    await addReservation(fresh);
    await addLedgerEntry(ledger(fresh.id));
    assert.equal(isUnpaidDepositExpired(fresh), true);
    assert.equal(isUnpaidDepositNoticeReady(fresh), false);
    assert.equal(reservationHoldsSlot(fresh), true);
  });

  it("o próprio navegador volta a ver a Gisele; outro token não libera o hold", async () => {
    const held = reservation({ id: "res_hold" });
    await addReservation(held);
    await addLedgerEntry(ledger(held.id));

    const blocked = listAvailableSlots({
      date: "2026-12-30",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [held],
      preferredByService: { "svc_maquiagem-social": "pro_gisele_faglioni" },
    });
    assert.equal(blocked.includes("16:00"), false);

    const ownIds = ownUnpaidSiteHoldIds([held], TOKEN, "11900000001");
    assert.deepEqual(ownIds, ["res_hold"]);
    const freed = listAvailableSlots({
      date: "2026-12-30",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [held],
      preferredByService: { "svc_maquiagem-social": "pro_gisele_faglioni" },
      excludeReservationIds: ownIds,
    });
    assert.equal(freed.includes("16:00"), true);

    const stranger = ownUnpaidSiteHoldIds([held], OTHER_TOKEN, "11900000001");
    assert.deepEqual(stranger, []);
    const stillBlocked = assertSlotAvailable({
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [held],
      preferredByService: { "svc_maquiagem-social": "pro_gisele_faglioni" },
      excludeReservationIds: stranger,
    });
    assert.equal(stillBlocked.ok, false);
  });

  it("hold de encaixe da equipe não entra na liberação do navegador", async () => {
    const staff = reservation({
      id: "res_1_encaixe",
      notes: "Encaixe — sinal PIX, aguardando pagamento",
      bookingTokenHash: hashBookingToken(TOKEN),
    });
    await addReservation(staff);
    await addLedgerEntry(ledger(staff.id));
    assert.deepEqual(ownUnpaidSiteHoldIds([staff], TOKEN, "11900000001"), []);
  });

  it("mesmo aparelho com outro telefone não libera o hold", async () => {
    const held = reservation({ id: "res_outro_fone" });
    await addReservation(held);
    await addLedgerEntry(ledger(held.id));
    assert.deepEqual(ownUnpaidSiteHoldIds([held], TOKEN, "11900000002"), []);
    assert.deepEqual(ownUnpaidSiteHoldIds([held], TOKEN, ""), []);
  });

  it("aviso público por telefone não revela nome nem horário de outra pessoa", () => {
    const other = reservation({
      id: "res_outra",
      customerName: "Outra Pessoa",
      startTime: "18:00",
      bookingTokenHash: hashBookingToken(OTHER_TOKEN),
      assignments: [
        {
          serviceId: "svc_maquiagem-social",
          professionalId: "pro_anderson_augusto",
          startTime: "18:00",
          endTime: "19:00",
        },
      ],
    });
    const warning = findDuplicateWarning({
      name: "Cliente Teste",
      phone: "11900000001",
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [other],
      audience: "public",
    });
    assert.ok(warning);
    assert.equal(warning?.scope, "phone");
    assert.equal(warning?.message.includes("Outra Pessoa"), false);
    assert.equal(warning?.message.includes("18:00"), false);
  });

  it("não cancela o primeiro hold se a segunda conferência falhar", async () => {
    const first = reservation({ id: "res_um" });
    const second = reservation({
      id: "res_dois",
      startTime: "16:30",
      assignments: [
        {
          serviceId: "svc_maquiagem-social",
          professionalId: "pro_gisele_faglioni",
          startTime: "16:30",
          endTime: "17:30",
        },
      ],
    });
    await addReservation(first);
    await addReservation(second);
    await addLedgerEntry(ledger(first.id));
    await addLedgerEntry(ledger(second.id));

    const result = await releaseOwnUnpaidHolds([first.id, second.id], async (item) =>
      item.id === second.id ? "unknown" : "unpaid",
    );
    assert.equal(result.ok, false);
    assert.equal(getReservation(first.id)?.status, "pending_deposit");
    assert.equal(getReservation(second.id)?.status, "pending_deposit");
  });

  it("marca a substituição no mesmo cancelamento", async () => {
    const held = reservation({ id: "res_troca" });
    await addReservation(held);
    await addLedgerEntry(ledger(held.id));
    const result = await releaseOwnUnpaidHolds([held.id], async () => "unpaid");
    assert.equal(result.ok, true);
    const saved = getReservation(held.id);
    assert.equal(saved?.status, "cancelled");
    assert.equal(saved?.notes?.includes("Substituída pela cliente"), true);
  });

  it("preferência gravada distingue escolha, sem preferência e ficha antiga", () => {
    const recorded = preferenceRecordFromChoice(
      ["svc_maquiagem-social", "svc_escova"],
      { "svc_maquiagem-social": "pro_gisele_faglioni" },
    );
    assert.equal(recorded["svc_maquiagem-social"], "pro_gisele_faglioni");
    assert.equal(recorded["svc_escova"], null);

    const current = reservation({
      id: "res_pref",
      professionalPreferenceByService: recorded,
    });
    assert.equal(preferenceLabelForService(current, "svc_maquiagem-social"), "Gisele Faglioni");
    assert.equal(preferenceLabelForService(current, "svc_escova"), "Sem preferência");

    const old = reservation({ id: "res_old", professionalPreferenceByService: undefined });
    assert.equal(preferenceLabelForService(old, "svc_maquiagem-social"), "Preferência não registrada");
  });

  it("refazer com nome diferente e o mesmo telefone pede confirmação da troca", async () => {
    const held = reservation({
      id: "res_refaz",
      customerName: "Ana e Joao",
    });
    await addReservation(held);
    await addLedgerEntry(ledger(held.id));
    const ids = ownOverlappingHoldIds({
      reservations: [held],
      token: TOKEN,
      phone: "11900000001",
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
    });
    assert.deepEqual(ids, ["res_refaz"]);
    assert.match(REPLACE_HOLD_MESSAGE, /pré-reserva sem pagamento/);
    const otherPhone = ownOverlappingHoldIds({
      reservations: [held],
      token: TOKEN,
      phone: "11900000002",
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
    });
    assert.deepEqual(otherPhone, []);
  });

  it("PIX tardio em ficha substituída não reabre a reserva", async () => {
    const held = reservation({
      id: "res_substituida",
      status: "cancelled",
      notes: "Substituída pela cliente",
    });
    await addReservation(held);
    await addLedgerEntry(ledger(held.id, "paid"));
    const confirmed = await confirmReservationAfterPaidDeposit(held.id, held.depositCents);
    assert.equal(confirmed, false);
    assert.equal(getReservation(held.id)?.status, "cancelled");
  });

  it("a prévia sem preferência usa a mesma semente da ficha gravada", () => {
    const preview = planReservationAssignments({
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [],
      drawKey: slotAssignmentDrawKey("2026-12-30", "16:00", ["svc_maquiagem-social"]),
    });
    const booked = planReservationAssignments({
      date: "2026-12-30",
      startTime: "16:00",
      serviceIds: ["svc_maquiagem-social"],
      reservations: [],
      drawKey: slotAssignmentDrawKey("2026-12-30", "16:00", ["svc_maquiagem-social"]),
    });
    assert.ok(preview);
    assert.deepEqual(preview, booked);
  });
});
