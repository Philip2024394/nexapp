// src/app/nex-native/manage/shipment-center/page.tsx
//
// Owner directive 2026-11-30 · side-drawer entry · "Shipment Center".
// Cream-background landing with a cinematic DHL cargo jet flyover
// (plane enters from the top-left header, flies horizontally across
// the header band and exits off the top-right edge · fifth pass).
//
// Owner directive 2026-11-30 (third pass) · drawer swap · the page
// now exposes the X-Rated Tool Belts shop burger menu (same drawer
// the shop cover uses) instead of the NEX ControlDrawer, so the
// drawer the user is already familiar with is reachable from this
// page too. Shop cover content is resolved server-side.

import type * as React from "react";
import { getBusinessBySlug } from "@/lib/nex-native/business-service";
import { getShopCoverContent } from "@/lib/nex-native/shop-cover-service";
import { ShipmentCenterClient } from "./_shipment-center-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const X_RATED_SLUG = "x-rated-tool-belts";

export default async function ShipmentCenterPage(): Promise<React.JSX.Element> {
  // Resolve the X-Rated Tool Belts shop so the burger menu paints
  // with its real address / hours / FAQ etc. If the business row is
  // missing (fresh env), fall back to null — BurgerMenu handles null
  // content gracefully with its own mock defaults per field.
  const business = await getBusinessBySlug(X_RATED_SLUG);
  const content = business ? await getShopCoverContent(business.id) : null;

  return <ShipmentCenterClient content={content} />;
}
