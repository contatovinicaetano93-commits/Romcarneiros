import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer } from "@/components/site/Footer";
import { ReserveForm } from "@/components/site/ReserveForm";
import { getBrand } from "@/lib/brand";
import { LOGO_SRC } from "@/lib/images";
import { SITE_COPY } from "@/lib/site-copy";

export const metadata: Metadata = {
  title: "Reservar",
};

export default function ReservarPage() {
  const brand = getBrand();
  return (
    <main className="min-h-screen bg-sand-light">
      <header className="border-b border-ink/10 bg-foam">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
          <Link href="/" className="inline-flex items-center">
            <Image
              src={LOGO_SRC}
              alt="ROM. CARNEIROS"
              width={120}
              height={45}
              className="h-9 w-auto"
            />
          </Link>
          <a
            href={`https://wa.me/${brand.whatsappE164}`}
            className="text-sm text-olive"
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
        <h1 className="font-display text-4xl text-ink md:text-5xl">{SITE_COPY.reserve.title}</h1>
        <p className="landing-prose mt-3 max-w-xl text-ink/90">{SITE_COPY.reserve.body}</p>
        <p className="landing-prose mt-3 max-w-xl text-sm text-ink/80">
          {SITE_COPY.reserve.howItWorks}
        </p>
        <p className="landing-prose mt-2 max-w-xl text-xs leading-relaxed text-ink/70">
          {SITE_COPY.reserve.finePrint}
        </p>
        <div className="mt-10">
          <ReserveForm />
        </div>
      </div>
      <Footer />
    </main>
  );
}
