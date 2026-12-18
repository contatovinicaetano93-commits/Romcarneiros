import { isStoreDurable } from "@/lib/store";
import { listPricedServices } from "@/lib/pricing";
import { getBrand } from "@/lib/brand";

export function OpsChecklist() {
  const brand = getBrand();
  const priced = listPricedServices();
  const withPrice = priced.filter((s) => s.priceCents != null).length;
  const placeholderWhatsapp = brand.whatsappE164 === "5581999999999";
  const durable = isStoreDurable();

  const items = [
    {
      ok: !placeholderWhatsapp,
      label: "WhatsApp da operação",
      detail: placeholderWhatsapp
        ? "Ainda é o número de exemplo — atualize BRAND ou NEXT_PUBLIC_WHATSAPP."
        : brand.whatsappDisplay,
    },
    {
      ok: withPrice === priced.length,
      label: "Preços do catálogo",
      detail:
        withPrice === priced.length
          ? "Todos os serviços têm preço."
          : `${withPrice}/${priced.length} com preço — Amanda completa em Serviços.`,
    },
    {
      ok: durable,
      label: "Banco de dados",
      detail: durable
        ? "DATABASE_URL ativo — reservas sobrevivem ao deploy."
        : "Sem DATABASE_URL — dados somem em cold start. Criar Neon e colar a URL.",
    },
    {
      ok: Boolean(process.env.ADMIN_PASSWORD),
      label: "Senha do painel",
      detail: process.env.ADMIN_PASSWORD
        ? "ADMIN_PASSWORD configurada."
        : "Defina ADMIN_PASSWORD no Vercel.",
    },
  ];

  return (
    <section className="rounded-2xl border border-ink/10 bg-foam p-5">
      <h2 className="font-sans text-lg font-semibold text-ink">Checklist da Amanda</h2>
      <p className="mt-1 text-sm text-ink/55">
        O que já está pronto para operar sem depender da API Itaú.
      </p>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.label} className="flex gap-3 text-sm">
            <span
              className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                item.ok ? "bg-olive" : "bg-terracotta"
              }`}
            />
            <div>
              <p className="font-medium text-ink">{item.label}</p>
              <p className="text-ink/55">{item.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
