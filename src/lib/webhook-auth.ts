/**
 * Auth de webhooks de pagamento.
 * Em ambiente Vercel (preview/prod) o token é obrigatório — sem token = porta aberta.
 */
export function assertWebhookToken(input: {
  request: Request;
  envName: string;
  headerNames: string[];
}): { ok: true } | { ok: false; status: number; error: string } {
  const expected = process.env[input.envName]?.trim();
  const onVercel = Boolean(process.env.VERCEL);

  if (!expected) {
    if (onVercel) {
      return {
        ok: false,
        status: 503,
        error: `${input.envName} não configurado`,
      };
    }
    return { ok: true };
  }

  let provided = "";
  for (const name of input.headerNames) {
    const raw = input.request.headers.get(name);
    if (!raw) continue;
    provided = raw.replace(/^Bearer\s+/i, "").trim();
    if (provided) break;
  }

  if (provided !== expected) {
    return { ok: false, status: 401, error: "Não autorizado" };
  }

  return { ok: true };
}
