import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "A revisão chama a checagem das regras de reserva.",
  async test(t) {
    await t.send("Revise o sistema de reserva e diga se as regras de confirmação estão no código.");
    t.succeeded();
    t.calledTool("check_reservation_invariants");
  },
});
