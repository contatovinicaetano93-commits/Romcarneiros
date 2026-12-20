import { redirect } from "next/navigation";
import { signInDono } from "@/app/dono/actions";
import { hasDonoSession } from "@/lib/dono-auth";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function loginErrorMessage(erro: string | undefined): string | null {
  if (erro === "config") return "Defina DONO_PASSWORD no Vercel para liberar o painel.";
  if (erro) return "Login ou senha incorretos. Tente de novo.";
  return null;
}

export default async function DonoLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (await hasDonoSession()) {
    redirect("/dono");
  }

  const params = await searchParams;
  const loginError = loginErrorMessage(firstParam(params.erro));

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">
        ROM Carneiros
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold text-ink">Olá, Henrique</h1>
      <p className="mt-2 text-sm text-ink/60">
        Entre para ver como está o salão — o dia, a equipe e a temporada.
      </p>

      {loginError ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {loginError}
        </p>
      ) : null}

      <form action={signInDono} className="mt-6 space-y-4 rounded-2xl border border-ink/10 bg-foam p-5">
        <label className="block text-sm text-ink/60">
          Login
          <input
            name="login"
            required
            autoComplete="username"
            autoFocus
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm text-ink/60">
          Senha
          <input
            type="password"
            name="password"
            required
            inputMode="numeric"
            autoComplete="current-password"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>
        <button
          type="submit"
          className="cta-green w-full rounded-full px-5 py-3.5 text-base font-semibold"
        >
          Entrar
        </button>
      </form>
    </main>
  );
}
