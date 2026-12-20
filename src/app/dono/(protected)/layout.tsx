import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasDonoSession } from "@/lib/dono-auth";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProtectedDonoLayout({ children }: { children: ReactNode }) {
  await ensureStoreReady();
  if (!(await hasDonoSession())) {
    redirect("/dono/login");
  }
  return children;
}
