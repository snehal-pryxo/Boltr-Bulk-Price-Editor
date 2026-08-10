import { redirect } from "@remix-run/node";
import { Link, Outlet, useLoaderData, useRouteError } from "@remix-run/react";
import { boundary } from "@shopify/shopify-app-remix/server";
import { AppProvider } from "@shopify/shopify-app-remix/react";
import { NavMenu } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { syncShopDetails } from "../models/shop.server";
import { getBillingCreditState, getSavedBillingPlan } from "../lib/billing-plan.server";
import { withShopifyEmbeddedParams } from "../lib/shopify-embedded-url";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  await syncShopDetails({ admin, session });
  const url = new URL(request.url);

  if (url.pathname !== "/app/billing") {
    const billingPlanSetting = await getSavedBillingPlan(session.shop);

    if (!billingPlanSetting?.value) {
      throw redirect(withShopifyEmbeddedParams("/app/billing", url.search, session.shop));
    }

    if (url.pathname !== "/app") {
      const creditState = await getBillingCreditState(session.shop);

      if (!creditState.hasCredits) {
        throw redirect(
          withShopifyEmbeddedParams(
            "/app?billing_status=credits_exhausted",
            url.search,
            session.shop,
          ),
        );
      }
    }
  }

  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData();

  return (
    <AppProvider isEmbeddedApp apiKey={apiKey}>
      <NavMenu>
        <Link to="/app" rel="home">
          Home
        </Link>
        <Link to="/app/tasks">Tasks</Link>
        <Link to="/app/sales">Sales</Link>
        <Link to="/app/analytics">Analytics</Link>
        <Link to="/app/tools">Tools</Link>
        <Link to="/app/settings">Settings</Link>
        <Link to="/app/billing">Billings</Link>
      </NavMenu>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs Remix to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  const headers = new Headers(boundary.headers(headersArgs));

  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Vercel-CDN-Cache-Control", "no-store");

  return headers;
};
