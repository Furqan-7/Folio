import { indiaLastDeathYear, usCutoffYear } from "@folio/shared";
import { Closing } from "./components/site/cta/Closing";
import { Product } from "./components/site/deepdive/Product";
import { Faq } from "./components/site/faq/Faq";
import { Features } from "./components/site/Features";
import { Hero } from "./components/site/Hero";
import { Nav } from "./components/site/Nav";
import { Pricing } from "./components/site/pricing/Pricing";
import { Rights } from "./components/site/rights/Rights";
import { HowItWorks } from "./components/site/setup/HowItWorks";
import { Sources } from "./components/site/Sources";
import { Streaks } from "./components/site/streaks/Streaks";
import { fromPrice, type PlansResponse } from "./lib/billing";
import { publicGet } from "./lib/server";

// Rebuilt daily, so the copyright years on the page move with the calendar.
export const revalidate = 86400;

export default async function Landing() {
  const year = new Date().getUTCFullYear();
  const premiumPrice = fromPrice(await publicGet<PlansResponse>("/billing/plans", 3600));
  return (
    <div className="min-h-screen overflow-x-clip bg-[#0f0f0f] font-sans antialiased [font-optical-sizing:none]">
      <Nav />
      <main>
        <Hero />
        <Sources />
        <div id="features" className="scroll-mt-[80px]">
          <Features />
        </div>
        <div id="product" className="scroll-mt-[80px] pb-[160px] pt-[160px]">
          <Product />
        </div>
        <div id="how" className="scroll-mt-[80px] pb-[160px]">
          <HowItWorks />
        </div>
        <div id="streaks" className="scroll-mt-[80px] pb-[160px]">
          <Streaks />
        </div>
        <div id="library" className="scroll-mt-[80px] pb-[160px]">
          <Rights year={year} usCutoff={usCutoffYear(year)} indiaLastDeath={indiaLastDeathYear(year)} />
        </div>
        <div id="pricing" className="scroll-mt-[80px] pb-[160px]">
          <Pricing premiumPrice={premiumPrice} />
        </div>
        <div id="faq" className="scroll-mt-[80px] pb-[160px]">
          <Faq />
        </div>
      </main>
      <Closing />
    </div>
  );
}
