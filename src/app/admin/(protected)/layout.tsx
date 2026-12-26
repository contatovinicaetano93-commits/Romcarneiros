import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/admin-auth";
import {
  expireUnpaidDeposits,
  reconcileItauDeposits,
} from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login");
  }

  // Hidratação também roda em cada page — o App Router pode paralelizar layout+page.
  await ensureStoreReady();
  await reconcileItauDeposits({ includeCancelled: true });
  await expireUnpaidDeposits({ repairCancelled: true });

  return children;
}
