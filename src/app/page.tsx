import { AboutRom } from "@/components/site/AboutRom";
import { CarneirosBreak } from "@/components/site/CarneirosBreak";
import { DiscoverCarneiros } from "@/components/site/DiscoverCarneiros";
import { FaqLocation } from "@/components/site/FaqLocation";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Hero } from "@/components/site/Hero";
import { MobileReserveBar } from "@/components/site/MobileReserveBar";
import { PayPalComingSoonNotice } from "@/components/site/PayPalComingSoonNotice";
import { ReserveCta } from "@/components/site/ReserveCta";
import { Services } from "@/components/site/Services";
import { TeamRom } from "@/components/site/TeamRom";
import { isPayPalConfigured } from "@/lib/paypal/client";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const paypalReady =
    isPayPalConfigured() && Boolean(process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim());

  return (
    <main className="pb-24 md:pb-0">
      <Header />
      <Hero />
      {paypalReady ? null : (
        <div className="bg-sand-light px-5 py-4 md:px-8">
          <div className="mx-auto max-w-3xl">
            <PayPalComingSoonNotice />
          </div>
        </div>
      )}
      <DiscoverCarneiros />
      <CarneirosBreak />
      <Services />
      <TeamRom />
      <AboutRom />
      <FaqLocation showPayPalNotice={!paypalReady} />
      <ReserveCta />
      <Footer />
      <MobileReserveBar />
    </main>
  );
}
