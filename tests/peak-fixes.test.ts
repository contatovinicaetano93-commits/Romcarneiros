import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { isValidCustomerPhone } from "../src/lib/customer-phone";
import { isSameCustomer } from "../src/lib/customer-identity";
import { PROFESSIONALS } from "../src/lib/professionals";
import { parseProSession, pinMatches, proSessionValue } from "../src/lib/pro-auth";
import { professionalAccessPin } from "../src/lib/pro-pin";
import { isOperationOpenDate, isPublicSoldOutDate } from "../src/lib/constants";
import {
  isPublicBookingDatePast,
  isPublicBookingSlotPast,
} from "../src/lib/public-booking-window";
import { consumeRateLimit } from "../src/lib/rate-limit";
import {
  cancelProvedUnpaidHolds,
  ownHoldsStillUnpaid,
  restoreReleasedHolds,
} from "../src/lib/replace-own-holds";
import {
  addLedgerEntry,
  addReservation,
  getReservation,
  updateLedgerStatus,
} from "../src/lib/store";
import type { LedgerEntry, Reservation } from "../src/lib/types";

function resetStore() {
  globalThis.__romStore = {
    reservations: [],
    ledger: [],
    servicePrices: {},
    hydrated: true,
    hydrateChain: Promise.resolve(),
  };
}

function reservation(id: string): Reservation {
  return {
    id,
    customerName: "Cliente Teste",
    customerPhone: "351912345678",
    customerEmail: "teste@example.com",
    serviceIds: ["svc_escova"],
    date: "2026-12-31",
    startTime: "16:00",
    status: "pending_deposit",
    depositCents: 12900,
    totalCents: 43000,
    depositExternalReference: `${id}SINAL`,
    createdAt: new Date().toISOString(),
  };
}

function ledger(reservationId: string, status: LedgerEntry["status"]): LedgerEntry {
  return {
    id: `led_${reservationId}`,
    reservationId,
    kind: "sinal",
    channel: "pix_conta",
    status,
    amountCents: 12900,
    externalReference: `${reservationId}SINAL`,
    providerPaymentId: null,
    nsu: null,
    paidAt: status === "paid" ? new Date().toISOString() : null,
    reconciledAt: null,
    createdAt: new Date().toISOString(),
  };
}

describe("correções do pico", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    process.env.ADMIN_PASSWORD = "senha-teste-painel";
    resetStore();
  });

  it("não deixa PIN no cadastro público da equipe", () => {
    for (const pro of PROFESSIONALS) {
      assert.equal("accessPin" in pro, false);
    }
  });

  it("PIN novo tem 6 dígitos, o antigo de 4 não entra e a sessão é assinada", () => {
    const pin = professionalAccessPin("pro_alex_mello");
    assert.ok(pin);
    assert.equal(pin?.length, 6);
    assert.equal(pinMatches("pro_alex_mello", pin ?? ""), true);
    assert.equal(pinMatches("pro_alex_mello", "0000"), false);
    const pins = PROFESSIONALS.map((pro) => professionalAccessPin(pro.id));
    assert.equal(pins.every((value) => value && value.length === 6), true);
    assert.equal(new Set(pins).size, pins.length);
    assert.equal(professionalAccessPin("pro_alex_mello"), pin);

    const session = proSessionValue("pro_alex_mello");
    assert.ok(session);
    assert.equal(session?.includes("::"), false);
    assert.deepEqual(parseProSession(session ?? ""), { proId: "pro_alex_mello" });
    assert.equal(parseProSession("pro_alex_mello::0000"), null);
    assert.equal(parseProSession(`${session}x`), null);
  });

  it("aceita telefone estrangeiro e ainda reconhece a mesma cliente", () => {
    assert.equal(isValidCustomerPhone("+351 912 345 678"), true);
    assert.equal(isValidCustomerPhone("11900000001"), true);
    assert.equal(isValidCustomerPhone("123"), false);
    assert.equal(
      isSameCustomer(
        { customerName: "Ana Lima", customerPhone: "+351 912 345 678" },
        { customerName: "Ana Lima", customerPhone: "351912345678" },
      ),
      true,
    );
  });

  it("bloqueia dia e horário passados só na janela pública", () => {
    const now = new Date("2026-12-30T18:10:00-03:00");
    assert.equal(isPublicBookingDatePast("2026-12-29", now), true);
    assert.equal(isPublicBookingDatePast("2026-12-30", now), false);
    assert.equal(isPublicBookingSlotPast("2026-12-30", "18:00", now), true);
    assert.equal(isPublicBookingSlotPast("2026-12-30", "18:30", now), false);
    assert.equal(isPublicBookingSlotPast("2026-12-31", "10:00", now), false);
  });

  it("esgota 31/12 só no site e mantém o dia aberto para a operação", () => {
    assert.equal(isPublicSoldOutDate("2026-12-31"), true);
    assert.equal(isPublicSoldOutDate("2027-01-02"), false);
    assert.equal(isOperationOpenDate("2026-12-31"), true);
    assert.equal(isOperationOpenDate("2027-01-01"), false);
    assert.equal(isOperationOpenDate("2027-01-02"), true);
  });

  it("não troca lançamento pago por cancelado e ainda aceita estorno", async () => {
    const item = reservation("res_pago");
    await addReservation(item);
    await addLedgerEntry(ledger(item.id, "paid"));

    const cancelled = await updateLedgerStatus(`led_${item.id}`, "cancelled");
    assert.equal(cancelled?.status, "paid");

    const refunded = await updateLedgerStatus(`led_${item.id}`, "refunded");
    assert.equal(refunded?.status, "refunded");
  });

  it("não cancela o primeiro hold se o segundo já foi pago", async () => {
    const first = reservation("res_primeiro");
    const second = reservation("res_segundo");
    await addReservation(first);
    await addReservation(second);
    await addLedgerEntry(ledger(first.id, "pending"));
    await addLedgerEntry(ledger(second.id, "paid"));
    const result = await cancelProvedUnpaidHolds([first.id, second.id]);
    assert.equal(result.ok, false);
    assert.equal(getReservation(first.id)?.status, "pending_deposit");
    assert.equal(getReservation(second.id)?.status, "pending_deposit");
  });

  it("não reabre hold cancelado se o PIX dele já caiu", async () => {
    const first = reservation("res_restaura");
    await addReservation(first);
    await addLedgerEntry(ledger(first.id, "pending"));
    const cancelled = await cancelProvedUnpaidHolds([first.id]);
    assert.equal(cancelled.ok, true);
    await updateLedgerStatus(`led_${first.id}`, "paid");
    await restoreReleasedHolds([{ id: first.id, notes: first.notes }]);
    assert.equal(getReservation(first.id)?.status, "cancelled");
  });

  it("conferir hold antigo não cancela a ficha", async () => {
    const held = reservation("res_hold");
    await addReservation(held);
    await addLedgerEntry(ledger(held.id, "pending"));
    const check = ownHoldsStillUnpaid([held.id]);
    assert.equal(check.ok, true);
    assert.equal(getReservation(held.id)?.status, "pending_deposit");
  });

  it("limite folgado bloqueia só depois de muitas tentativas", async () => {
    const key = `test:${Date.now()}`;
    for (let i = 0; i < 3; i += 1) {
      assert.equal(await consumeRateLimit(key, 3, 60_000), true);
    }
    assert.equal(await consumeRateLimit(key, 3, 60_000), false);
  });
});
