function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function RescheduleFlash({
  params,
}: {
  params: Record<string, string | string[] | undefined>;
}) {
  const status = firstParam(params.horario);
  if (status === "ok") {
    const customer = firstParam(params.cliente);
    const startTime = firstParam(params.novo);
    const dateLabel = firstParam(params.novoDia);
    const email = firstParam(params.email);
    return (
      <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
        Agendamento ajustado{customer ? ` para ${customer}` : ""}
        {dateLabel ? ` em ${dateLabel}` : ""}
        {startTime ? ` às ${startTime}` : ""}. A agenda já mostra o novo horário.
        {email === "ok"
          ? " A cliente recebeu a confirmação por e-mail."
          : email
            ? ` O e-mail não saiu: ${email}.`
            : ""}
      </p>
    );
  }
  if (status === "erro") {
    return (
      <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
        {firstParam(params.msg) ?? "Não foi possível ajustar o agendamento."}
      </p>
    );
  }
  return null;
}
