import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminPaymentsSync } from "@/components/admin/AdminPaymentsSync";
import { hasAdminSession } from "@/lib/admin-auth";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  if (!(await hasAdminSession())) {
    redirect("/admin/login");
  }

  // Hidratação também roda em cada page — o App Router pode paralelizar layout+page.
  await ensureStoreReady();

  return (
    <>
      <AdminPaymentsSync />
      {children}
    </>
  );
}
