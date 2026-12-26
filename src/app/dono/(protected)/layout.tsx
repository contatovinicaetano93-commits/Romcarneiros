import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasDonoSession } from "@/lib/dono-auth";
import { expireUnpaidDeposits, reconcileItauDeposits } from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProtectedDonoLayout({ children }: { children: ReactNode }) {
  await ensureStoreReady();
  await reconcileItauDeposits({ includeCancelled: true });
  await expireUnpaidDeposits();
  if (!(await hasDonoSession())) {
    redirect("/dono/login");
  }
  return children;
}
