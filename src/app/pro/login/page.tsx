import { signInProfessional } from "@/app/admin/actions";
import { ProLoginSubmit } from "@/components/pro/ProLoginSubmit";
import { listProfessionals } from "@/lib/professionals";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ProLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const erro = firstParam(params.erro);
  const selected = firstParam(params.pro) ?? listProfessionals()[0]?.id ?? "";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">
        Painel do profissional
      </p>
      <h1 className="mt-2 font-sans text-3xl font-bold text-ink">Sua agenda</h1>
      <p className="mt-2 text-sm text-ink/60">
        Só horários e clientes dos seus serviços — sem caixa nem dados da operação.
      </p>

      {erro ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {erro === "limite"
            ? "Muitas tentativas agora. Espere alguns minutos e tente de novo."
            : "PIN inválido. Confira os 6 dígitos com a Amanda (Admin → Profissionais)."}
        </p>
      ) : null}

      <form action={signInProfessional} className="mt-6 space-y-4 rounded-2xl border border-ink/10 bg-foam p-5">
        <label className="block text-sm text-ink/60">
          Profissional
          <select
            name="proId"
            defaultValue={selected}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
          >
            {listProfessionals().map((pro) => (
              <option key={pro.id} value={pro.id}>
                {pro.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-ink/60">
          PIN
          <input
            name="pin"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            pattern="[0-9]{6}"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            placeholder="6 dígitos"
          />
        </label>
        <ProLoginSubmit />
      </form>
    </main>
  );
}
