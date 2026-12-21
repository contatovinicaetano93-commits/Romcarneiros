"use client";

import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";
import { useEffect, useRef, useState } from "react";
import { OPERATION } from "@/lib/constants";

type PayPalUsdCheckoutProps = {
  clientId: string;
  booking: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    serviceIds: string[];
    date: string;
    startTime: string;
    professionalByService: Record<string, string>;
  };
  onPaid: (result: { reservationId: string; amountUsd: string }) => void;
};

export function PayPalUsdCheckout({ clientId, booking, onPaid }: PayPalUsdCheckoutProps) {
  const [paymentType, setPaymentType] = useState<"DEPOSIT" | "FULL_SERVICE">("DEPOSIT");
  const [amountUsd, setAmountUsd] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const holdRef = useRef<string | null>(null);

  async function releaseHold(reservationId: string) {
    await fetch("/api/payments/paypal/cancel-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reservationId,
        customerEmail: booking.customerEmail,
      }),
    }).catch(() => undefined);
  }

  useEffect(() => {
    let cancelled = false;
    setAmountUsd(null);
    setQuoteError(null);
    const params = new URLSearchParams({
      date: booking.date,
      serviceIds: booking.serviceIds.join(","),
      paymentType,
    });
    void fetch(`/api/payments/paypal/quote?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json().catch(() => null)) as {
          amountUsd?: string;
          error?: string;
        } | null;
        if (cancelled) return;
        if (!response.ok || !json?.amountUsd) {
          setQuoteError(json?.error || "Não foi possível calcular o valor em dólar.");
          return;
        }
        setAmountUsd(json.amountUsd);
      })
      .catch(() => {
        if (!cancelled) setQuoteError("Falha ao calcular o valor em dólar.");
      });
    return () => {
      cancelled = true;
    };
  }, [booking.date, booking.serviceIds, paymentType]);

  return (
    <div className="space-y-3 rounded-2xl border border-ink/10 bg-foam p-4">
      <p className="text-sm font-medium text-ink">International checkout · USD</p>
      <p className="text-xs text-ink/60">
        PayPal or international card. No CPF. The amount is calculated on our server.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setPaymentType("DEPOSIT")}
          className={`rounded-xl border px-3 py-2 text-left text-sm ${
            paymentType === "DEPOSIT" ? "border-olive bg-olive/10" : "border-ink/10"
          }`}
        >
          Deposit {OPERATION.depositPercent}%
        </button>
        <button
          type="button"
          onClick={() => setPaymentType("FULL_SERVICE")}
          className={`rounded-xl border px-3 py-2 text-left text-sm ${
            paymentType === "FULL_SERVICE" ? "border-olive bg-olive/10" : "border-ink/10"
          }`}
        >
          Pay in full
        </button>
      </div>

      {amountUsd ? (
        <p className="text-lg font-semibold text-ink">USD {amountUsd}</p>
      ) : (
        <p className="text-sm text-ink/50">{quoteError ?? "Calculating USD…"}</p>
      )}

      <p className="text-xs text-ink/55">
        Deposit holds the time. The rest can be paid at the salon. Late arrival over{" "}
        {OPERATION.lateToleranceMinutes} minutes or cancellation follows the same deposit rule as
        the Brazilian checkout.
      </p>

      {amountUsd && !quoteError ? (
        <PayPalScriptProvider
          options={{
            clientId,
            currency: "USD",
            intent: "capture",
            components: "buttons",
            enableFunding: "card",
          }}
        >
          <PayPalButtons
            style={{ layout: "vertical", label: "paypal" }}
            disabled={busy}
            forceReRender={[paymentType, amountUsd]}
            createOrder={async () => {
              setPayError(null);
              setBusy(true);
              const response = await fetch("/api/payments/paypal/create-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...booking, paymentType }),
              });
              const json = (await response.json().catch(() => null)) as {
                orderId?: string;
                reservationId?: string;
                error?: string;
              } | null;
              setBusy(false);
              if (!response.ok || !json?.orderId || !json.reservationId) {
                throw new Error(json?.error || "Could not start PayPal.");
              }
              holdRef.current = json.reservationId;
              return json.orderId;
            }}
            onApprove={async (data) => {
              setBusy(true);
              setPayError(null);
              const response = await fetch("/api/payments/paypal/capture-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: data.orderID }),
              });
              const json = (await response.json().catch(() => null)) as {
                reservationId?: string;
                amountUsd?: string;
                error?: string;
              } | null;
              setBusy(false);
              if (!response.ok || !json?.reservationId || !json.amountUsd) {
                setPayError(json?.error || "Payment was not confirmed.");
                return;
              }
              holdRef.current = null;
              onPaid({ reservationId: json.reservationId, amountUsd: json.amountUsd });
            }}
            onCancel={() => {
              if (holdRef.current) void releaseHold(holdRef.current);
              holdRef.current = null;
              setPayError("PayPal checkout cancelled. You can try again.");
            }}
            onError={() => {
              if (holdRef.current) void releaseHold(holdRef.current);
              holdRef.current = null;
              setPayError("PayPal could not complete. Try again.");
            }}
          />
        </PayPalScriptProvider>
      ) : null}

      {payError ? <p className="text-sm text-coral">{payError}</p> : null}
    </div>
  );
}
