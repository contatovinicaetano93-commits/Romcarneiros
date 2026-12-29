import {
  expireUnpaidDeposits,
  reconcileItauDeposits,
} from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export type AdminPaymentSyncResult = {
  confirmed: string[];
  expired: string[];
  changed: boolean;
};

let syncInFlight: Promise<AdminPaymentSyncResult> | null = null;

async function runAdminPaymentSync(): Promise<AdminPaymentSyncResult> {
  await ensureStoreReady();
  const recovered = await reconcileItauDeposits({ includeCancelled: true });
  const result = await expireUnpaidDeposits({ repairCancelled: true });
  const confirmed = [...new Set([...recovered.confirmed, ...result.confirmed])];
  return {
    confirmed,
    expired: result.expired,
    changed: confirmed.length > 0 || result.expired.length > 0,
  };
}

/** Concilia PIX e expira sinais vencidos. Pedidos simultâneos compartilham a mesma rodada. */
export async function syncAdminPayments(): Promise<AdminPaymentSyncResult> {
  if (syncInFlight) return syncInFlight;
  const run = runAdminPaymentSync().finally(() => {
    if (syncInFlight === run) syncInFlight = null;
  });
  syncInFlight = run;
  return run;
}
