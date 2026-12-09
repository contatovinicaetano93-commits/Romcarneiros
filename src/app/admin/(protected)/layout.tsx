import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/admin-auth";
import { ensureStoreReady } from "@/lib/store";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  await ensureStoreReady();

  if (!(await hasAdminSession())) {
    redirect("/admin/login");
  }

  return children;
}
