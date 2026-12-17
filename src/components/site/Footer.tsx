import Image from "next/image";
import Link from "next/link";
import { getBrand } from "@/lib/brand";
import { LOGO_SRC } from "@/lib/images";
import { SITE_COPY } from "@/lib/site-copy";

export function Footer() {
  const brand = getBrand();
  return (
    <footer className="bg-foam px-5 py-10 md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <Image
            src={LOGO_SRC}
            alt="ROM. CARNEIROS"
            width={140}
            height={53}
            className="h-10 w-auto"
          />
          <p className="mt-3 max-w-md text-sm text-ink/80">{SITE_COPY.footer.line1}</p>
          <p className="mt-1 text-sm text-ink/70">{SITE_COPY.footer.line2}</p>
          <p className="mt-1 text-sm text-ink/70">{SITE_COPY.footer.line3}</p>
        </div>
        <div className="flex flex-wrap gap-5 text-sm font-medium text-ink/80">
          <Link href="/#descobrir" className="hover:text-ink">
            Destino
          </Link>
          <Link href="/#servicos" className="hover:text-ink">
            Serviços
          </Link>
          <Link href="/#equipe" className="hover:text-ink">
            Equipe
          </Link>
          <Link href="/#faq" className="hover:text-ink">
            Dúvidas
          </Link>
          <Link href="/reservar" className="hover:text-ink">
            Reservar
          </Link>
          <a
            href={`https://wa.me/${brand.whatsappE164}`}
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink"
          >
            WhatsApp
          </a>
          <a
            href="https://maps.google.com/?q=Villa+Mouton+Estrada+Praia+dos+Carneiros+Tamandar%C3%A9"
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink"
          >
            Como chegar
          </a>
        </div>
      </div>
    </footer>
  );
}
