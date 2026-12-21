import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { confirmEncaixeMachinePayment, isMachineChannel } from "@/lib/encaixe-payment";
import { ensureStoreReady } from "@/lib/store";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  await ensureStoreReady();
  const body = (await request.json().catch(() => null)) as {
    reservationId?: string;
    channel?: string;
    nsu?: string;
  } | null;

  const reservationId = body?.reservationId?.trim() ?? "";
  const channel = body?.channel?.trim() ?? "";
  if (!reservationId || !isMachineChannel(channel)) {
    return NextResponse.json(
      { error: "Informe a reserva e se pagou no cartão ou no PIX da Rede." },
      { status: 400 },
    );
  }

  const result = await confirmEncaixeMachinePayment({
    reservationId,
    channel,
    nsu: body?.nsu,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.view, { headers: { "Cache-Control": "no-store" } });
}
