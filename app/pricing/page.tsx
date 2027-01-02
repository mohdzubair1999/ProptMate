import type { Metadata } from "next";
import Link from "next/link";
import PricingCards from "@/components/PricingCards";
import { TRIAL_DAYS, displayPlans } from "@/lib/plans";
import { getLivePrices } from "@/lib/pricing";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";

export const metadata: Metadata = {
  title: "Pricing — ProptMate",
  description: `Simple monthly plans for property inspections, with a ${TRIAL_DAYS}-day free trial on every plan.`,
};

export const revalidate = 600;

export default async function PricingPage() {
  const plans = displayPlans(await getLivePrices());
  return (
    <div className="min-h-screen bg-paper flex flex-col">
      <SiteNav />
      <main className="flex-1 px-6 sm:px-10 py-16">
        <div className="max-w-7xl mx-auto">
          <h1 className="font-display font-700 text-4xl sm:text-5xl text-ink text-center">Simple, monthly pricing</h1>
          <p className="text-slate text-center mt-3" data-testid="pricing-trial">{TRIAL_DAYS}-day free trial on any plan — cancel anytime before it ends and you won't be charged.</p>
          <div className="mt-12">
            <PricingCards plans={plans} />
          </div>
          <p className="text-sm text-slate text-center mt-10">
            Need more than {plans[plans.length - 1].propertyLimit} properties, or something different?{" "}
            <Link href="/contact" className="text-ink underline">Get in touch</Link>.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
