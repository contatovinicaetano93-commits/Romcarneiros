import { signInAdmin } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { hasAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";

function loginErrorMessage(erro: string | string[] | undefined): string | null {
  const value = Array.isArray(erro) ? erro[0] : erro;
  if (value === "config") return "Defina ADMIN_PASSWORD no Vercel para liberar o painel.";
  if (value === "1") return "Senha incorreta.";
  if (value === "limite") return "Muitas tentativas agora. Espere alguns minutos e tente de novo.";
  return null;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string | string[]; next?: string | string[] }>;
}) {
  if (await hasAdminSession()) {
    redirect("/admin");
  }

  const params = await searchParams;
  const loginError = loginErrorMessage(params.erro);
  const nextRaw = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = nextRaw && nextRaw.startsWith("/admin") ? nextRaw : "/admin";

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title="Acesso da operação"
        description="Painel da Amanda — reservas, agenda e caixa."
      />
      {loginError ? (
        <p className="rounded-xl border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-ink">
          {loginError}
        </p>
      ) : null}
      <form action={signInAdmin} className="space-y-4 rounded-2xl border border-ink/10 bg-foam p-5">
        <input type="hidden" name="next" value={next} />
        <label className="block text-sm text-ink/60">
          Senha
          <input
            type="password"
            name="password"
            required
            autoFocus
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <button type="submit" className="cta-green w-full rounded-full px-5 py-2.5 text-sm font-semibold">
          Entrar
        </button>
      </form>
    </div>
  );
}
