import { AboutRom } from "@/components/site/AboutRom";
import { CarneirosBreak } from "@/components/site/CarneirosBreak";
import { DiscoverCarneiros } from "@/components/site/DiscoverCarneiros";
import { FaqLocation } from "@/components/site/FaqLocation";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Hero } from "@/components/site/Hero";
import { MobileReserveBar } from "@/components/site/MobileReserveBar";
import { ReserveCta } from "@/components/site/ReserveCta";
import { Services } from "@/components/site/Services";
import { TeamRom } from "@/components/site/TeamRom";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="pb-24 md:pb-0">
      <Header />
      <Hero />
      <DiscoverCarneiros />
      <CarneirosBreak />
      <Services />
      <TeamRom />
      <AboutRom />
      <FaqLocation />
      <ReserveCta />
      <Footer />
      <MobileReserveBar />
    </main>
  );
}
