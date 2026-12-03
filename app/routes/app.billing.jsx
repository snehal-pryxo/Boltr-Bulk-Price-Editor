import { json, redirect } from "@remix-run/node";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
  useSearchParams,
} from "@remix-run/react";
import { useEffect, useRef } from "react";
import { TitleBar } from "@shopify/app-bridge-react";
import {
  Badge,
  BlockStack,
  Box,
  Banner,
  Button,
  ButtonGroup,
  Divider,
  Icon,
  InlineStack,
  Layout,
  Page,
  Text,
} from "@shopify/polaris";
import { CheckIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import { ALL_PRICING_PLAN_KEYS, PLAN_TIERS } from "../lib/pricing-plans";
import db from "../db.server";

const FREE_PLAN_NAME = "Free Plan";
const BILLING_PLAN_SETTING_KEY = "billing.plan";

export async function loader({ request }) {
  const { billing, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const hasBillingReturn = url.searchParams.get("billing_return") === "1";
  const requestedPlan = url.searchParams.get("billing_plan") || "";
  const billingTestMode = isBillingTestMode();
  const billingCheck = await billing.check({
    plans: ALL_PRICING_PLAN_KEYS,
    isTest: billingTestMode,
  });
  const activeSubscription = billingCheck.appSubscriptions?.[0] || null;
  const activePlan = activeSubscription?.name || FREE_PLAN_NAME;
  const hasActivePayment = Boolean(billingCheck.hasActivePayment);

  const billingStatus = getBillingStatus({
    hasBillingReturn,
    requestedPlan,
    hasActivePayment,
    activePlan,
  });

  if (!hasBillingReturn || billingStatus?.verified) {
    await saveBillingPlan(session.shop, activePlan);
  }

  return json({
    activePlan,
    billingStatus,
    billingTestMode,
    hasActivePayment,
  });
}


export async function action({ request }) {
  const { billing, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const plan = String(formData.get("plan") || "");

  if (plan === "free") {
    try {
      const billingCheck = await billing.check({
        plans: ALL_PRICING_PLAN_KEYS,
        isTest: isBillingTestMode(),
      });

      await Promise.all(
        (billingCheck.appSubscriptions || []).map((subscription) =>
          billing.cancel({
            subscriptionId: subscription.id,
            isTest: isBillingTestMode(),
            prorate: true,
          }),
        ),
      );

      await saveBillingPlan(session.shop, FREE_PLAN_NAME);

      return redirect("/app?billing_status=free_plan_active");
    } catch (error) {
      console.error("Unable to activate free billing plan.", {
        shop: session.shop,
        error,
      });

      return json(
        {
          ok: false,
          message:
            "We could not activate the Free Plan. Please try again or contact support.",
        },
        { status: 500 },
      );
    }
  }

  if (!ALL_PRICING_PLAN_KEYS.includes(plan)) {
    return json({ ok: false, message: "Invalid plan selected." }, { status: 400 });
  }

  const returnUrl = getBillingReturnUrl(session.shop, plan);

  try {
    return await billing.request({
      plan,
      isTest: isBillingTestMode(),
      returnUrl,
    });
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }

    console.error("Unable to create Shopify app subscription.", {
      shop: session.shop,
      plan,
      error,
    });

    return json(
      {
        ok: false,
        message:
          "Shopify could not open the billing approval page. Please try again.",
      },
      { status: 500 },
    );
  }
}

function isBillingTestMode() {
  if (process.env.SHOPIFY_BILLING_TEST) {
    return process.env.SHOPIFY_BILLING_TEST !== "false";
  }

  return true;
}

function getBillingReturnUrl(shop, plan) {
  const storeHandle = String(shop || "").replace(".myshopify.com", "");
  const appHandle = process.env.SHOPIFY_APP_HANDLE || "bulk-price-editor-boltr";
  const returnSearchParams = new URLSearchParams({
    billing_return: "1",
    billing_plan: plan,
  });

  if (storeHandle && appHandle) {
    return `https://admin.shopify.com/store/${storeHandle}/apps/${appHandle}/app/billing?${returnSearchParams.toString()}`;
  }

  const returnUrl = new URL(
    "/app/billing",
    process.env.SHOPIFY_APP_URL || "https://app.local",
  );
  returnUrl.search = returnSearchParams.toString();
  return returnUrl.toString();
}

function getBillingStatus({
  hasBillingReturn,
  requestedPlan,
  hasActivePayment,
  activePlan,
}) {
  if (!hasBillingReturn) {
    return null;
  }

  if (
    hasActivePayment &&
    ALL_PRICING_PLAN_KEYS.includes(requestedPlan) &&
    activePlan === requestedPlan
  ) {
    return {
      tone: "success",
      message: `${activePlan} is active.`,
      verified: true,
      redirectToApp: true,
    };
  }

  return {
    tone: "warning",
    message:
      "Billing approval was not completed. You can choose a paid plan again when you are ready.",
  };
}

async function saveBillingPlan(shop, plan) {
  if (!shop || !plan) {
    return null;
  }

  return db.priceEditorSetting.upsert({
    where: {
      shop_key: {
        shop,
        key: BILLING_PLAN_SETTING_KEY,
      },
    },
    create: {
      shop,
      key: BILLING_PLAN_SETTING_KEY,
      value: plan,
    },
    update: {
      value: plan,
    },
  });
}

function getSelectedInterval(searchParams) {
  return searchParams.get("interval") === "yearly" ? "yearly" : "monthly";
}

function PlanCard({ plan, interval, activePlan, hasActivePayment, submittingPlan }) {
  const planKey = interval === "yearly" ? plan.yearlyPlan : plan.monthlyPlan;
  const price = interval === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
  const intervalLabel = planKey ? (interval === "yearly" ? "/year" : "/month") : "";
  const submittedPlanKey = planKey || "free";
  const isCurrent = planKey ? activePlan === planKey : !hasActivePayment;
  const isLoading = submittingPlan === submittedPlanKey;

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--p-color-bg-surface)",
        borderRadius: "var(--p-border-radius-300)",
        boxShadow: "var(--p-shadow-100)",
        outline: plan.highlight
          ? "2px solid var(--p-color-border-emphasis)"
          : "none",
        overflow: "hidden",
      }}
    >
        <Box padding="500">
          <BlockStack gap="400">
            <InlineStack align="space-between" blockAlign="center" gap="200">
              <Text as="h2" variant="headingMd">
                {plan.name}
              </Text>
              {isCurrent ? (
                <Badge tone="success">Current</Badge>
              ) : plan.highlight ? (
                <Badge tone="info">{plan.highlight}</Badge>
              ) : null}
            </InlineStack>

            <InlineStack gap="100" blockAlign="end">
              <Text as="p" variant="headingXl" fontWeight="bold">
                {price}
              </Text>
              {intervalLabel ? (
                <Box paddingBlockEnd="100">
                  <Text as="span">{intervalLabel}</Text>
                </Box>
              ) : null}
            </InlineStack>

            {planKey ? (
              <Form method="post">
                <input type="hidden" name="plan" value={planKey} />
                <Button
                  submit
                  fullWidth
                  variant={isCurrent ? "secondary" : "primary"}
                  disabled={isCurrent || Boolean(submittingPlan)}
                  loading={isLoading}
                >
                  {isCurrent ? "Current plan" : "Choose plan"}
                </Button>
              </Form>
            ) : (
              <Form method="post">
                <input type="hidden" name="plan" value="free" />
                <Button
                  submit
                  fullWidth
                  disabled={isCurrent || Boolean(submittingPlan)}
                  loading={isLoading}
                  variant="secondary"
                >
                  {isCurrent ? "Current plan" : "Free plan"}
                </Button>
              </Form>
            )}
          </BlockStack>
        </Box>

        <Divider />

        <Box padding="500">
          <BlockStack gap="300">
            <Text as="h3" variant="headingSm" tone="subdued">
              Usage
            </Text>
            <Feature>Unlimited sales</Feature>
            <Feature>Unlimited tasks</Feature>
            <Feature strong>{plan.priceChangeLimit}</Feature>
          </BlockStack>
        </Box>

        <Divider />

        <Box padding="500">
          <BlockStack gap="300">
            <Text as="h3" variant="headingSm" tone="subdued">
              Features
            </Text>
            {plan.features.map((feature) => (
              <Feature key={feature}>{feature}</Feature>
            ))}
          </BlockStack>
        </Box>
    </div>
  );
}

function Feature({ children, strong = false }) {
  return (
    <InlineStack gap="200" blockAlign="start" wrap={false}>
      <div style={{ flexShrink: 0 }}>
        <Icon source={CheckIcon} tone="success" />
      </div>
      <Text as="span" fontWeight={strong ? "semibold" : "regular"}>
        {children}
      </Text>
    </InlineStack>
  );
}

export default function PricingPage() {
  const { activePlan, billingStatus, billingTestMode, hasActivePayment } =
    useLoaderData();
  const actionData = useActionData();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const processedBillingReturn = useRef(false);
  const interval = getSelectedInterval(searchParams);
  const submittingPlan =
    navigation.state === "submitting"
      ? String(navigation.formData?.get("plan") || "")
      : "";

  const updateBillingInterval = (nextInterval) => {
    const next = new URLSearchParams(searchParams);
    next.set("interval", nextInterval);
    setSearchParams(next);
  };

  useEffect(() => {
    if (!billingStatus?.redirectToApp || processedBillingReturn.current) {
      return;
    }

    processedBillingReturn.current = true;
    navigate("/app", { replace: true });
  }, [billingStatus?.redirectToApp, navigate]);

  return (
    <>
      <TitleBar title="Boltr Bulk Price Editor" />
      <Page title="Manage your plan" fullWidth>
        <Layout>
          <Layout.Section>
            <BlockStack gap="600">
              {billingStatus ? (
                <Banner tone={billingStatus.tone}>
                  <Text as="p">{billingStatus.message}</Text>
                </Banner>
              ) : null}

              {actionData?.message ? (
                <Banner tone={actionData.ok ? "success" : "critical"}>
                  <Text as="p">{actionData.message}</Text>
                </Banner>
              ) : null}

              {billingTestMode ? (
                <InlineStack align="center">
                  <Badge tone="attention">Shopify billing test mode</Badge>
                </InlineStack>
              ) : null}

              <InlineStack align="center">
                <ButtonGroup variant="segmented">
                  <Button
                    pressed={interval === "monthly"}
                    onClick={() => updateBillingInterval("monthly")}
                  >
                    Monthly
                  </Button>
                  <Button
                    pressed={interval === "yearly"}
                    onClick={() => updateBillingInterval("yearly")}
                  >
                    Yearly (2 months free)
                  </Button>
                </ButtonGroup>
              </InlineStack>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                  gap: 20,
                  alignItems: "stretch",
                  width: "100%",
                  maxWidth: 1040,
                  margin: "0 auto",
                  paddingBottom: 80,
                }}
              >
                {PLAN_TIERS.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    interval={interval}
                    activePlan={activePlan}
                    hasActivePayment={hasActivePayment}
                    submittingPlan={submittingPlan}
                  />
                ))}
              </div>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </Page>
    </>
  );
}
