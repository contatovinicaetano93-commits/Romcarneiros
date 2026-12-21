import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasDonoSession } from "@/lib/dono-auth";

export const dynamic = "force-dynamic";

export default async function ProtectedDonoLayout({ children }: { children: ReactNode }) {
  if (!(await hasDonoSession())) {
    redirect("/dono/login");
  }
  return children;
}
