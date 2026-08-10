export const PRICING_PLANS = {
  basicMonthly: "Marchant Billing Charge - Basic Monthly",
  standardMonthly: "Marchant Billing Charge - Standard Monthly",
  unlimitedMonthly: "Marchant Billing Charge - Unlimited Monthly",
  basicYearly: "Marchant Billing Charge - Basic Yearly",
  standardYearly: "Marchant Billing Charge - Standard Yearly",
  unlimitedYearly: "Marchant Billing Charge - Unlimited Yearly",
};

export const ALL_PRICING_PLAN_KEYS = Object.values(PRICING_PLANS);

export const FREE_PLAN_NAME = "Free Plan";

export const PLAN_TIERS = [
  {
    id: "free",
    name: "Free Plan",
    monthlyPlan: null,
    yearlyPlan: null,
    monthlyPrice: "$0",
    yearlyPrice: "$0",
    priceChangeLimit: "150 price changes per month",
    features: [
      "Bulk edit tasks",
      "Scheduled tasks",
      "Manual sales",
      "Scheduled sales",
      "Cost editing",
      "Margin editing",
      "Shopify Markets support",
      "Track new products in sales",
      "Auto re-apply price changes",
    ],
  },
  {
    id: "basic",
    name: "Basic",
    monthlyPlan: PRICING_PLANS.basicMonthly,
    yearlyPlan: PRICING_PLANS.basicYearly,
    monthlyPrice: "$7.99",
    yearlyPrice: "$79.90",
    priceChangeLimit: "1,000 price changes per month",
    features: [
      "Bulk edit tasks",
      "Scheduled tasks",
      "Manual sales",
      "Scheduled sales",
      "Cost editing",
      "Margin editing",
      "Shopify Markets support",
      "Track new products in sales",
      "Auto re-apply price changes",
    ],
  },
  {
    id: "standard",
    name: "Standard",
    monthlyPlan: PRICING_PLANS.standardMonthly,
    yearlyPlan: PRICING_PLANS.standardYearly,
    monthlyPrice: "$12.99",
    yearlyPrice: "$129.90",
    priceChangeLimit: "15,000 price changes per month",
    features: [
      "Bulk edit tasks",
      "Scheduled tasks",
      "Manual sales",
      "Scheduled sales",
      "Cost editing",
      "Margin editing",
      "Shopify Markets support",
      "Track new products in sales",
      "Auto re-apply price changes",
    ],
  },
  {
    id: "unlimited",
    name: "Unlimited",
    monthlyPlan: PRICING_PLANS.unlimitedMonthly,
    yearlyPlan: PRICING_PLANS.unlimitedYearly,
    monthlyPrice: "$17.99",
    yearlyPrice: "$179.90",
    priceChangeLimit: "Unlimited price changes",
    features: [
      "Bulk edit tasks",
      "Scheduled tasks",
      "Manual sales",
      "Scheduled sales",
      "Cost editing",
      "Margin editing",
      "Shopify Markets support",
      "Track new products in sales",
      "Auto re-apply price changes",
    ],
  },
];

export function findPlanTier(planName) {
  const activePlan = String(planName || FREE_PLAN_NAME);

  return (
    PLAN_TIERS.find((tier) =>
      [tier.name, tier.monthlyPlan, tier.yearlyPlan].includes(activePlan),
    ) || PLAN_TIERS[0]
  );
}

export function getPlanCreditAmount(planName) {
  const tier = findPlanTier(planName);
  const limit = String(tier.priceChangeLimit || "");

  if (limit.toLowerCase().includes("unlimited")) {
    return "Unlimited";
  }

  const rawAmount = limit.match(/[\d,]+/)?.[0];
  return rawAmount ? Number(rawAmount.replaceAll(",", "")) : 0;
}

export function formatPlanCredits(credits) {
  if (String(credits).toLowerCase() === "unlimited") {
    return "Unlimited";
  }

  const amount = Number(credits);
  return Number.isFinite(amount) ? new Intl.NumberFormat("en-US").format(amount) : "0";
}
