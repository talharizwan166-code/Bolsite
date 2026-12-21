import type { Metadata } from "next";
import { Faq, Features, Hero, HowItWorks, LandingNav, SiteFooter } from "@/components/landing/Sections";

export const metadata: Metadata = {
  title: "BolSite: speak, and your website appears",
  description:
    "BolSite is a free voice-controlled website builder. Describe your business in English or Urdu and watch your site build live, then edit it by voice and export it as HTML.",
  alternates: { canonical: "/" },
};

export default function LandingPage() {
  return (
    <>
      <LandingNav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Features />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
