import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer } from "@/components/site/Footer";
import { ReserveForm } from "@/components/site/ReserveForm";
import { getBrand } from "@/lib/brand";
import { LOGO_SRC } from "@/lib/images";
import { isPayPalConfigured } from "@/lib/paypal/client";
import { listPricedServices } from "@/lib/pricing";
import { ensureStoreReady } from "@/lib/store";

export const metadata: Metadata = {
  title: "Reservar",
};

export const dynamic = "force-dynamic";

export default async function ReservarPage() {
  await ensureStoreReady();
  const brand = getBrand();
  const services = listPricedServices({ activeOnly: true });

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

      <div className="mx-auto max-w-3xl px-5 py-8 md:py-12">
        <ReserveForm
          services={services}
          paypalClientId={
            isPayPalConfigured() ? (process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim() ?? "") : ""
          }
        />
      </div>
      <Footer />
    </main>
  );
}
