import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { syncAdminPayments } from "@/lib/payments/admin-sync";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const result = await syncAdminPayments();
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
