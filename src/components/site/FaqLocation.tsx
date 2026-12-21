import { OPERATION, paypalComingSoonNotice } from "@/lib/constants";
import { SITE_COPY } from "@/lib/site-copy";

const FAQ_ITEMS = [
  {
    q: "Como funciona o sinal?",
    a: "Você escolhe os serviços e o horário no site, paga 30% de sinal via PIX e a reserva fica garantida. O restante é pago no local, no dia do atendimento.",
  },
  {
    q: "E se eu atrasar?",
    a: OPERATION.lateToleranceNote,
  },
  {
    q: "Posso cancelar ou remarcar?",
    a: "Cancelamentos e remarcações seguem a mesma regra do não comparecimento: o sinal não é reembolsado. Fale conosco no WhatsApp o quanto antes para tentar encaixar outro horário.",
  },
  {
    q: "O que muda no dia 31/12?",
    a: "Em 31/12 os serviços têm acréscimo de 20% sobre a tabela base. Nos demais dias de atendimento vale o valor listado em Serviços.",
  },
  {
    q: "Onde fica o ROM Carneiros?",
    a: `${OPERATION.venue}, ${OPERATION.address}. Atendimento de ${OPERATION.openHour}h às ${OPERATION.closeHour}h, de 26/12 a 02/01 (fechado em 01/01).`,
  },
] as const;

const MAP_QUERY = encodeURIComponent(
  "Villa Mouton Estrada Praia dos Carneiros Tamandaré PE",
);

export function FaqLocation({ showPayPalNotice = false }: { showPayPalNotice?: boolean }) {
  const items = showPayPalNotice
    ? [
        ...FAQ_ITEMS.slice(0, 1),
        { q: "Quando o PayPal fica disponível?", a: paypalComingSoonNotice() },
        ...FAQ_ITEMS.slice(1),
      ]
    : FAQ_ITEMS;
  return (
    <section id="faq" className="bg-greige px-5 py-20 md:px-8 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <span className="accent-line mb-5" />
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">Dúvidas</p>
          <h2 className="mt-3 font-sans text-3xl font-bold tracking-tight text-ink md:text-4xl">
            Antes de reservar
          </h2>
          <p className="landing-prose mt-4 text-base leading-relaxed text-ink/85">
            {SITE_COPY.reserve.howItWorks}
          </p>

          <dl className="mt-10 space-y-6">
            {items.map((item) => (
              <div key={item.q} className="border-t border-ink/10 pt-5">
                <dt className="font-sans text-base font-semibold text-ink">{item.q}</dt>
                <dd className="landing-prose mt-2 text-sm leading-relaxed text-ink/75">{item.a}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <span className="accent-line mb-5" />
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">Local</p>
          <h2 className="mt-3 font-sans text-3xl font-bold tracking-tight text-ink md:text-4xl">
            Villa Mouton
          </h2>
          <p className="landing-prose mt-4 text-base leading-relaxed text-ink/85">
            {OPERATION.address} · cerca de 10 min a pé da praia, no centro do Réveillon Carneiros.
          </p>
          <p className="mt-3 text-sm text-ink/70">
            {OPERATION.openHour}h–{OPERATION.closeHour}h · 26/12 a 02/01 (fechado em 01/01)
          </p>

          <div className="mt-8 overflow-hidden rounded-2xl border border-ink/10 bg-foam shadow-sm">
            <iframe
              title="Mapa Villa Mouton — Praia dos Carneiros"
              src={`https://maps.google.com/maps?q=${MAP_QUERY}&z=15&output=embed`}
              className="h-72 w-full border-0 md:h-96"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>

          <a
            href={`https://www.google.com/maps/search/?api=1&query=${MAP_QUERY}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex text-sm font-semibold text-olive transition hover:text-ink"
          >
            Abrir no Google Maps
          </a>
        </div>
      </div>
    </section>
  );
}
