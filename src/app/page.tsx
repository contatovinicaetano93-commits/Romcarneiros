import { AboutRom } from "@/components/site/AboutRom";
import { CarneirosBreak } from "@/components/site/CarneirosBreak";
import { DiscoverCarneiros } from "@/components/site/DiscoverCarneiros";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Hero } from "@/components/site/Hero";
import { ReserveCta } from "@/components/site/ReserveCta";
import { Services } from "@/components/site/Services";
import { TeamRom } from "@/components/site/TeamRom";

export default function HomePage() {
  return (
    <main>
      <Header />
      <Hero />
      <DiscoverCarneiros />
      <CarneirosBreak />
      <Services />
      <TeamRom />
      <AboutRom />
      <ReserveCta />
      <Footer />
    </main>
  );
}
