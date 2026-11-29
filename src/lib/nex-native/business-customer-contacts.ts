// src/lib/nex-native/business-customer-contacts.ts
//
// Owner directive 2026-11-29 · surfaces customer contact details to
// the merchant HQ inbox using EXISTING schema only. No new table,
// no migration.
//
// Data sources already present in the sandbox:
//   · nex_conversation(business_id, about_product_id, created_at)
//     + nex_conversation_participant(conversation_id, account_id, side)
//     gives the customer↔business relationship record · one row per
//     (customer, conversation) pair.
//   · nex_account(display_name, phone_country_code, phone_national_number,
//     supabase_user_id) gives name + phone and the auth.users link.
//   · auth.users.email gives the email (resolved via Supabase admin API).
//
// Ownership gate:
//   · The viewer must own the business (nex_business.owner_account_id
//     = viewerAccountId). Fails loudly otherwise · never leaks a
//     different merchant's customer list.
//
// Server-only · imports "server-only". Service-role Supabase client
// (bypasses RLS by design). Callable from server components, server
// actions, and route handlers.

import "server-only";
import { nexSupabaseAdmin } from "./supabase-admin";
import { getBusinessById } from "./business-service";
import type { NexUuid } from "./types";

export interface BusinessCustomerContact {
  /** The customer's nex_account.id · identity anchor. */
  account_id: NexUuid;
  /** Customer-provided display name. */
  display_name: string;
  /** Email resolved from auth.users · null when the account has no
   *  linked auth.users row or the lookup fails. */
  email: string | null;
  /** E.164 phone (country_code + national_number concatenated) · null
   *  when either part is missing from nex_account. */
  phone_e164: string | null;
  /** Count of distinct conversations this customer has with this
   *  business · never zero (the row wouldn't exist otherwise). */
  conversation_count: number;
  /** ISO timestamp of the customer's earliest conversation with this
   *  business · used as "first contact" in the HQ UI. */
  first_contact_at: string;
  /** The product (nex_product.id) referenced by the customer's
   *  earliest conversation · null when the earliest thread was a
   *  general shop chat with no product attached. */
  first_product_id: NexUuid | null;
}

/**
 * Enumerate distinct customers who have opened a conversation with
 * a business owned by the viewer. Each returned row carries the
 * customer's name, email, phone, first-contact timestamp, and first
 * product context.
 *
 * Throws if `viewerAccountId` does not own `businessId`.
 *
 * Reads only. Never mutates. No schema dependencies beyond mig 001,
 * 002, 003, 004, 024 (all applied in sandbox).
 */
export async function listBusinessCustomerContacts(
  viewerAccountId: NexUuid,
  businessId: NexUuid,
): Promise<BusinessCustomerContact[]> {
  // 1 · Ownership gate · prevents cross-merchant leaks.
  const biz = await getBusinessById(businessId);
  if (!biz) {
    throw new Error(
      `business-customer-contacts: business ${businessId} not found`,
    );
  }
  if (biz.owner_account_id !== viewerAccountId) {
    throw new Error(
      `business-customer-contacts: viewer ${viewerAccountId} does not own business ${businessId}`,
    );
  }

  // 2 · Fetch every conversation for this business + its customer-side
  //     participants + the customer's nex_account fields. Oldest first
  //     so the first row encountered per customer is their earliest
  //     thread (drives first_contact_at + first_product_id).
  const { data: convRows, error: convErr } = await nexSupabaseAdmin
    .from("nex_conversation")
    .select(
      `
      id,
      about_product_id,
      created_at,
      nex_conversation_participant!inner (
        account_id,
        side,
        nex_account!inner (
          id,
          display_name,
          supabase_user_id,
          phone_country_code,
          phone_national_number
        )
      )
    `,
    )
    .eq("business_id", businessId)
    .eq("nex_conversation_participant.side", "customer")
    .order("created_at", { ascending: true });

  if (convErr) {
    throw new Error(
      `business-customer-contacts: conversation fetch failed · ${convErr.message}`,
    );
  }

  // 3 · Group by customer account_id. First encounter wins for
  //     first_contact_at + first_product_id (we ordered ascending).
  type Accumulator = {
    account_id: NexUuid;
    display_name: string;
    supabase_user_id: string | null;
    phone_e164: string | null;
    conversation_count: number;
    first_contact_at: string;
    first_product_id: NexUuid | null;
  };
  type JoinedRow = {
    id: NexUuid;
    about_product_id: NexUuid | null;
    created_at: string;
    nex_conversation_participant: Array<{
      account_id: NexUuid;
      side: string;
      nex_account: {
        id: NexUuid;
        display_name: string;
        supabase_user_id: string | null;
        phone_country_code: string | null;
        phone_national_number: string | null;
      };
    }>;
  };
  const byAccount = new Map<NexUuid, Accumulator>();
  for (const c of (convRows ?? []) as unknown as JoinedRow[]) {
    for (const p of c.nex_conversation_participant) {
      if (p.side !== "customer") continue;
      const phoneE164 =
        p.nex_account.phone_country_code && p.nex_account.phone_national_number
          ? `${p.nex_account.phone_country_code}${p.nex_account.phone_national_number}`
          : null;
      const existing = byAccount.get(p.account_id);
      if (existing) {
        existing.conversation_count += 1;
        continue;
      }
      byAccount.set(p.account_id, {
        account_id: p.account_id,
        display_name: p.nex_account.display_name,
        supabase_user_id: p.nex_account.supabase_user_id,
        phone_e164: phoneE164,
        conversation_count: 1,
        first_contact_at: c.created_at,
        first_product_id: c.about_product_id,
      });
    }
  }
  if (byAccount.size === 0) return [];

  // 4 · Resolve email via auth.admin.getUserById for each customer
  //     with a supabase_user_id. Honest null on lookup failure · the
  //     HQ inbox should still render contact rows even if a single
  //     auth lookup is transiently broken.
  const results: BusinessCustomerContact[] = [];
  for (const acc of byAccount.values()) {
    let email: string | null = null;
    if (acc.supabase_user_id) {
      try {
        const { data: userRes } =
          await nexSupabaseAdmin.auth.admin.getUserById(acc.supabase_user_id);
        email = userRes?.user?.email ?? null;
      } catch {
        email = null;
      }
    }
    results.push({
      account_id: acc.account_id,
      display_name: acc.display_name,
      email,
      phone_e164: acc.phone_e164,
      conversation_count: acc.conversation_count,
      first_contact_at: acc.first_contact_at,
      first_product_id: acc.first_product_id,
    });
  }

  // 5 · Newest first for the HQ UI.
  results.sort((a, b) =>
    a.first_contact_at > b.first_contact_at
      ? -1
      : a.first_contact_at < b.first_contact_at
        ? 1
        : 0,
  );
  return results;
}

/**
 * Same data as `listBusinessCustomerContacts` but keyed by
 * `account_id` for O(1) lookup from an inbox row. One entry per
 * distinct customer.
 */
export async function mapBusinessCustomerContactsByAccount(
  viewerAccountId: NexUuid,
  businessId: NexUuid,
): Promise<Map<NexUuid, BusinessCustomerContact>> {
  const list = await listBusinessCustomerContacts(viewerAccountId, businessId);
  const map = new Map<NexUuid, BusinessCustomerContact>();
  for (const c of list) map.set(c.account_id, c);
  return map;
}
