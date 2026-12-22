import { PlanPage, planMetadata } from "../plan-page";

export async function generateMetadata({ params }: PageProps<"/plan/[[...step]]">) {
  return planMetadata("en", (await params).step);
}

// The plans on sale and their prices, and next month's calendar, as of now: like /start.
export const dynamic = "force-dynamic";

/** The 30-day plan funnel (plan-page.tsx); other languages: [locale]/plan. */
export default async function EnglishPlanPage({ params, searchParams }: PageProps<"/plan/[[...step]]">) {
  return <PlanPage locale="en" segments={(await params).step} searchParams={await searchParams} />;
}
