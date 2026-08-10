import db from "../db.server";
import { FREE_PLAN_NAME, formatPlanCredits, getPlanCreditAmount } from "./pricing-plans";

export const BILLING_PLAN_SETTING_KEY = "billing.plan";
export const BILLING_CREDITS_SETTING_KEY = "billing.credits";

export async function getSavedBillingPlan(shop) {
  if (!shop) {
    return null;
  }

  return db.priceEditorSetting.findUnique({
    where: {
      shop_key: {
        shop,
        key: BILLING_PLAN_SETTING_KEY,
      },
    },
    select: { value: true },
  });
}

export async function activateBillingPlan(shop, plan) {
  if (!shop || !plan) {
    return null;
  }

  return db.$transaction(async (tx) => {
    const [planSetting, creditsSetting] = await Promise.all([
      tx.priceEditorSetting.findUnique({
        where: {
          shop_key: {
            shop,
            key: BILLING_PLAN_SETTING_KEY,
          },
        },
        select: { value: true },
      }),
      tx.priceEditorSetting.findUnique({
        where: {
          shop_key: {
            shop,
            key: BILLING_CREDITS_SETTING_KEY,
          },
        },
        select: { value: true },
      }),
    ]);
    const previousPlan = planSetting?.value ? String(planSetting.value) : "";
    const nextPlan = String(plan || FREE_PLAN_NAME);

    if (previousPlan === nextPlan) {
      return {
        plan: nextPlan,
        credits: creditsSetting?.value ?? 0,
        creditsAdded: 0,
      };
    }

    const planCredits = getPlanCreditAmount(nextPlan);
    const currentCredits = creditsSetting?.value;
    const nextCredits =
      planCredits === "Unlimited" || String(currentCredits).toLowerCase() === "unlimited"
        ? "Unlimited"
        : Math.max(0, Number(currentCredits) || 0) + planCredits;

    await tx.priceEditorSetting.upsert({
      where: {
        shop_key: {
          shop,
          key: BILLING_PLAN_SETTING_KEY,
        },
      },
      create: {
        shop,
        key: BILLING_PLAN_SETTING_KEY,
        value: nextPlan,
      },
      update: {
        value: nextPlan,
      },
    });

    await tx.priceEditorSetting.upsert({
      where: {
        shop_key: {
          shop,
          key: BILLING_CREDITS_SETTING_KEY,
        },
      },
      create: {
        shop,
        key: BILLING_CREDITS_SETTING_KEY,
        value: nextCredits,
      },
      update: {
        value: nextCredits,
      },
    });

    return {
      plan: nextPlan,
      credits: nextCredits,
      creditsAdded: planCredits,
    };
  });
}

export async function ensureBillingCreditsForSavedPlan(shop, plan) {
  if (!shop || !plan) {
    return 0;
  }

  const existingCredits = await db.priceEditorSetting.findUnique({
    where: {
      shop_key: {
        shop,
        key: BILLING_CREDITS_SETTING_KEY,
      },
    },
    select: { value: true },
  });

  if (existingCredits) {
    return existingCredits.value;
  }

  const startingCredits = getPlanCreditAmount(plan);

  await db.priceEditorSetting.create({
    data: {
      shop,
      key: BILLING_CREDITS_SETTING_KEY,
      value: startingCredits,
    },
  });

  return startingCredits;
}

export function getFormattedBillingCredits(settingValue) {
  return formatPlanCredits(settingValue ?? 0);
}
