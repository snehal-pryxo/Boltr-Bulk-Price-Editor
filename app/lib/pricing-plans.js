export const PRICING_PLANS = {
  basicMonthly: "Basic Monthly",
  unlimitedMonthly: "Unlimited Monthly",
  basicYearly: "Basic Yearly",
  unlimitedYearly: "Unlimited Yearly",
};

export const ALL_PRICING_PLAN_KEYS = Object.values(PRICING_PLANS);

export const PLAN_TIERS = [
  {
    id: "free",
    name: "Free Plan",
    monthlyPlan: null,
    yearlyPlan: null,
    monthlyPrice: "$0",
    yearlyPrice: "$0",
    priceChangeLimit: "150 price changes per month",
    features: ["Bulk edit tasks", "Manual sales"],
  },
  {
    id: "basic",
    name: "Basic",
    monthlyPlan: PRICING_PLANS.basicMonthly,
    yearlyPlan: PRICING_PLANS.basicYearly,
    monthlyPrice: "$2.99",
    yearlyPrice: "$29.90",
    priceChangeLimit: "500 price changes per month",
    features: ["Bulk edit tasks", "Manual sales", "Scheduled sales"],
  },
  {
    id: "unlimited",
    name: "Unlimited",
    highlight: "Best value",
    monthlyPlan: PRICING_PLANS.unlimitedMonthly,
    yearlyPlan: PRICING_PLANS.unlimitedYearly,
    monthlyPrice: "$5",
    yearlyPrice: "$50",
    priceChangeLimit: "Unlimited price changes",
    features: [
      "Bulk edit tasks",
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
