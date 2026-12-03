// src/app/nex-native/manage/products/[productId]/edit/page.tsx
//
// Owner-authorised 2026-10-30 (Product Upload World-Class brief) ·
// shared Edit Product route. Pre-fills the EditProductFormClient from
// the canonical nex_product row — INCLUDING the market block extracted
// from spec.__market — so sellers can revise without losing data.
//
// Server-side gates mirror the Edit action (defence-in-depth):
//   · Session (dev-override aware)
//   · Product exists
//   · Ownership (owning business belongs to the signed-in account) OR
//     NEX HQ admin (via NEX_ADMIN_EMAILS allow-list) · owner directive
//     2026-12-02 so HQ admin can edit any product from HQ, including
//     merchant-owned catalogues (e.g. X-Rated Belts).
//   · Category still registered (loader falls back to everything_else
//     when a row predates the registry · migration 239 not yet applied
//     in prod)
//
// Data assembly lives in loadEditProductInitial so the HQ admin
// slide-out drawer can hydrate the same form client without duplicating
// transformation logic.

import { notFound, redirect } from "next/navigation";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { isAdminSession } from "@/lib/nex-native/app/admin";
import { listBusinessesByOwner } from "@/lib/nex-native/business-service";
import * as productService from "@/lib/nex-native/product-service";
import { loadEditProductInitial } from "@/lib/nex-native/hq-shop/edit-product-initial";
import { EditProductFormClient } from "./_edit-client";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<React.JSX.Element> {
  const { productId } = await params;

  const session = await resolveSessionWithDevOverride();
  if (!session) {
    redirect(
      `/nex-native/sign-in?next=${encodeURIComponent(`/nex-native/manage/products/${productId}/edit`)}`,
    );
  }

  const product = await productService.getProductById(productId);
  if (!product) notFound();

  // Ownership · merchant-owner OR NEX HQ admin.
  const owned = await listBusinessesByOwner(session.account.id).catch(() => []);
  const owningBusiness = owned.find((b) => b.id === product.business_id);
  const isHqAdmin = isAdminSession(session);
  if (!owningBusiness && !isHqAdmin) {
    redirect(`/nex-native/manage/products/${productId}?e=not-owned`);
  }

  const result = await loadEditProductInitial(productId);
  if (!result.ok) {
    if (result.code === "not-found") notFound();
    // "no-spec" is impossible in practice (everything_else is always
    // registered) · defensive redirect preserved from the pre-extract code.
    redirect(`/nex-native/manage/products/${productId}?e=no-spec`);
  }

  return <EditProductFormClient {...result.payload} />;
}
