import Image from "next/image";
import Link from "next/link";
import { LOGO_SRC } from "@/lib/images";

export function Header() {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <Link href="/" className="inline-flex items-center">
          <Image
            src={LOGO_SRC}
            alt="ROM. CARNEIROS"
            width={140}
            height={53}
            className="logo-mark h-8 w-auto md:h-10"
            priority
          />
        </Link>
        <nav className="hero-nav flex max-w-[70%] flex-wrap items-center justify-end gap-x-4 gap-y-2 text-[12px] font-semibold sm:max-w-none sm:gap-5 md:gap-8 md:text-[13px]">
          <a href="#descobrir" className="transition hover:opacity-90">
            Destino
          </a>
          <a href="#servicos" className="transition hover:opacity-90">
            Serviços
          </a>
          <a href="#equipe" className="transition hover:opacity-90">
            Equipe
          </a>
          <a href="#faq" className="hidden transition hover:opacity-90 sm:inline">
            Dúvidas
          </a>
          <Link href="/reservar" className="transition hover:opacity-90">
            Reservar
          </Link>
        </nav>
      </div>
    </header>
  );
}
