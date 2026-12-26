import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type Check = {
  id: string;
  ok: boolean;
  detail: string;
};

function findRepoRoot(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(dir, "src/app/api/reservations/route.ts"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function read(root: string, relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

function check(id: string, ok: boolean, detail: string): Check {
  return { id, ok, detail };
}

export default defineTool({
  description:
    "Lê o código de reservas do ROM Carneiros e confere as regras que impedem cancelar PIX pago, confirmar sem pagamento ou perder o horário.",
  inputSchema: z.object({}),
  effect: "read",
  async execute() {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const root =
      findRepoRoot(here) ||
      findRepoRoot(process.cwd()) ||
      findRepoRoot(path.resolve(process.cwd(), ".."));
    if (!root) {
      return {
        ok: false,
        error: "Não achei o código de reservas a partir do diretório atual.",
        checks: [],
      };
    }

    const expire = read(root, "src/lib/payments/expire-deposit.ts");
    const reconcile = read(root, "src/lib/payments/reconcile.ts");
    const route = read(root, "src/app/api/reservations/route.ts");
    const status = read(root, "src/app/api/reservations/[id]/deposit-status/route.ts");
    const scheduling = read(root, "src/lib/scheduling.ts");
    const webhook = read(root, "src/lib/payments/itau/webhook.ts");
    const cron = read(root, "src/app/api/cron/expire-deposits/route.ts");

    const checks: Check[] = [
      check(
        "cob-desconhecida-nao-cancela",
        expire.includes('settled === "unknown"') && expire.includes("continue"),
        "Expiração só cancela PIX quando a cobrança no Itaú responde que não foi paga.",
      ),
      check(
        "sinal-pago-segura-horario",
        scheduling.includes('ledger?.kind === "sinal" && ledger.status === "paid"'),
        "Sinal pago segura a cadeira até a ficha confirmar.",
      ),
      check(
        "ficha-antes-da-cob",
        route.indexOf("await addReservation") < route.indexOf("await createCharge") &&
          route.indexOf("await addLedgerEntry") < route.indexOf("await createCharge"),
        "A ficha e o lançamento são gravados antes de criar a cobrança PIX.",
      ),
      check(
        "falha-pix-libera-horario",
        route.includes("cancelPendingReservation") && route.includes('status: 502'),
        "Se o PIX não for gerado, a ficha pendente é cancelada e o horário volta.",
      ),
      check(
        "recupera-cancelada-paga",
        expire.includes('ledger.status === "cancelled" || ledger.status === "paid"'),
        "A conciliação tenta reabrir ficha cancelada quando o sinal já está pago.",
      ),
      check(
        "cancelamento-do-painel-nao-volta",
        reconcile.includes("Cancelada no painel"),
        "Cancelamento feito no painel não é desfeito sozinho.",
      ),
      check(
        "poll-confirma-ledger-pago",
        status.includes("confirmReservationAfterPaidDeposit") && status.includes("paidUnconfirmed"),
        "A consulta de status confirma ficha pendente com sinal pago e avisa se o horário não puder voltar.",
      ),
      check(
        "webhook-exige-cob-paga",
        webhook.includes("proveItauDepositPaid") && webhook.includes('proof.state !== "paid"'),
        "Webhook só confirma depois de provar a cobrança paga no Itaú.",
      ),
      check(
        "expiracao-fecha-sinal-pix",
        expire.includes("closeUnpaidPixIfProven") && expire.includes("closeCancelledPendingPix"),
        "PIX não pago fecha o lançamento e avisa a cliente depois da consulta no banco.",
      ),
      check(
        "concilia-cancelada-com-sinal-pendente",
        expire.includes('ledger.status === "pending"'),
        "Ficha cancelada com sinal ainda pendente volta a ser consultada no Itaú.",
      ),
      check(
        "cron-exige-segredo-na-vercel",
        cron.includes("process.env.VERCEL") && cron.includes("CRON_SECRET"),
        "Na Vercel o cron de expiração não roda sem CRON_SECRET.",
      ),
      check(
        "paypal-nao-expira-na-janela-pix",
        expire.includes('ledger?.channel === "paypal"') && expire.includes("PENDING_DEPOSIT_HOLD_MS"),
        "Reserva PayPal usa a trava de 2 horas, não a janela de 1 hora do PIX.",
      ),
    ];

    return {
      ok: checks.every((item) => item.ok),
      repoRoot: root,
      failed: checks.filter((item) => !item.ok).map((item) => item.id),
      checks,
    };
  },
});
