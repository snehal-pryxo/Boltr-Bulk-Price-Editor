import db from "../db.server";
import { FREE_PLAN_NAME, formatPlanCredits, getPlanCreditAmount } from "./pricing-plans";

export const BILLING_PLAN_SETTING_KEY = "billing.plan";
export const BILLING_CREDITS_SETTING_KEY = "billing.credits";
export const BILLING_CREDITS_USED_SETTING_KEY = "billing.credits.used_changes";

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

export async function getBillingCreditState(shop) {
  if (!shop) {
    return {
      hasCredits: false,
      isUnlimited: false,
      credits: 0,
      formattedCredits: "0",
    };
  }

  const planSetting = await getSavedBillingPlan(shop);
  const credits = planSetting?.value
    ? await ensureBillingCreditsForSavedPlan(shop, planSetting.value)
    : 0;
  const isUnlimited = String(credits).toLowerCase() === "unlimited";
  const numericCredits = Number(credits);

  return {
    hasCredits: isUnlimited || (Number.isFinite(numericCredits) && numericCredits > 0),
    isUnlimited,
    credits: isUnlimited ? "Unlimited" : Math.max(0, Number.isFinite(numericCredits) ? numericCredits : 0),
    formattedCredits: getFormattedBillingCredits(credits),
  };
}

export async function consumeBillingCredits(shop, changeCount) {
  const amount = Math.max(0, Math.trunc(Number(changeCount) || 0));

  if (!shop || amount <= 0) {
    return getBillingCreditState(shop);
  }

  return db.$transaction(async (tx) => {
    const creditsSetting = await tx.priceEditorSetting.findUnique({
      where: {
        shop_key: {
          shop,
          key: BILLING_CREDITS_SETTING_KEY,
        },
      },
      select: { value: true },
    });
    const currentCredits = creditsSetting?.value ?? 0;

    if (String(currentCredits).toLowerCase() === "unlimited") {
      await incrementUsedChanges(tx, shop, amount);

      return {
        hasCredits: true,
        isUnlimited: true,
        credits: "Unlimited",
        formattedCredits: "Unlimited",
        consumed: amount,
      };
    }

    const nextCredits = Math.max(0, (Number(currentCredits) || 0) - amount);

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
    await incrementUsedChanges(tx, shop, amount);

    return {
      hasCredits: nextCredits > 0,
      isUnlimited: false,
      credits: nextCredits,
      formattedCredits: getFormattedBillingCredits(nextCredits),
      consumed: amount,
    };
  });
}

export async function reconcileBillingCreditsWithTotalChanges(shop, totalChanges) {
  const total = Math.max(0, Math.trunc(Number(totalChanges) || 0));

  if (!shop || total <= 0) {
    return getBillingCreditState(shop);
  }

  const usedSetting = await db.priceEditorSetting.findUnique({
    where: {
      shop_key: {
        shop,
        key: BILLING_CREDITS_USED_SETTING_KEY,
      },
    },
    select: { value: true },
  });
  const used = Math.max(0, Math.trunc(Number(usedSetting?.value) || 0));
  const delta = Math.max(0, total - used);

  if (!delta) {
    return getBillingCreditState(shop);
  }

  return consumeBillingCredits(shop, delta);
}

async function incrementUsedChanges(tx, shop, amount) {
  const usedSetting = await tx.priceEditorSetting.findUnique({
    where: {
      shop_key: {
        shop,
        key: BILLING_CREDITS_USED_SETTING_KEY,
      },
    },
    select: { value: true },
  });
  const nextUsed = Math.max(0, Number(usedSetting?.value) || 0) + amount;

  await tx.priceEditorSetting.upsert({
    where: {
      shop_key: {
        shop,
        key: BILLING_CREDITS_USED_SETTING_KEY,
      },
    },
    create: {
      shop,
      key: BILLING_CREDITS_USED_SETTING_KEY,
      value: nextUsed,
    },
    update: {
      value: nextUsed,
    },
  });
}

export function getFormattedBillingCredits(settingValue) {
  return formatPlanCredits(settingValue ?? 0);
}
