// src/lib/nex-native/cart-checkout/provision-and-sign-in.ts
//
// Guest chat-checkout · auto-create account + establish session so the
// subsequent cart-order post into the merchant's NEX Chat conversation
// has a signed-in buyer on the server side.
//
// Owner directive 2026-11-29 (Universal Chat-Based Order Submission ·
// rev. 2026-11-30): this helper mints the NEX account that a guest
// buyer needs so a subsequent CLIENT-SIDE encrypted order message can
// be sent into the shop owner's chat. The order payload itself is
// NEVER passed through here · phone, delivery address, buyer_notes and
// cart items live only inside the end-to-end-encrypted peer-message
// body that the browser emits after this call returns.
//
// Account creation stores ONLY identity-level information:
//   · display_name       — on nex_account row + user_metadata
//   · nex_source         — "guest_cart_checkout" for audit
//   · created_at_iso     — for audit
//
// Everything else (phone, country, delivery details, buyer notes,
// cart snapshot) is order data · it MUST stay inside the encrypted
// conversation and MUST NOT be copied onto auth.users.user_metadata
// or any other server-visible row. This is a hard owner requirement:
//
//   "Account creation should store only the information genuinely
//    required for the NEX account. Delivery details should remain
//    in the encrypted conversation, not be copied into account
//    metadata or a separate order database."
//
// Differs from `shop-enquiry/provision-account.ts` in ONE respect: this
// helper calls `supabase.auth.signUp(...)` via the SSR server client so
// a session cookie is written onto the response (the guest is now
// signed-in for the rest of the request + subsequent requests). The
// shop-enquiry helper used `auth.admin.createUser` with no session on
// purpose (the enquiry flow doesn't need a logged-in buyer). This one
// does because the follow-up encrypted send requires a valid session.
//
// Identity doctrine (2026-09-23) still honoured:
//   · no phone on auth.users.phone (which is the sealed "phone as
//     credential" column; we deliberately avoid it so the attribute
//     stays private).
//   · nex_account table shape unchanged (migration 001 · four cols).
//   · no new migration required.
//
// Password:
//   · a cryptographically random 32-byte base64 string is generated per
//     call and used for signUp. The buyer never sees it and never types
//     it. If they want to return to the app later they must claim their
//     account via the normal `/sign-in` email magic-link flow against
//     the email address they provided here.
//
// Failure modes:
//   · "email already registered" → outcome = `pre_existing_auth_user`.
//     Caller should redirect the buyer to `/sign-in?next=/nex-native/
//     cart` so they can sign in on the existing account and resubmit.
//     localStorage cart survives the round-trip.
//   · network / Supabase outage → outcome = `error` with message.
//   · signUp succeeded but nex_account insert failed → outcome = `error`
//     (auth.users row is NOT rolled back; account is claimable via
//     email on a later visit).

import "server-only";
import { randomBytes } from "node:crypto";
import { nexAppSsrServerClient } from "@/lib/nex-native/app/session";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";

export interface ProvisionAndSignInInput {
  readonly email: string;
  readonly displayName: string;
}

export type ProvisionAndSignInResult =
  | { readonly outcome: "created"; readonly accountId: string }
  | { readonly outcome: "signed_in_existing"; readonly accountId: string }
  | { readonly outcome: "pre_existing_auth_user" }
  | { readonly outcome: "error"; readonly message: string };

// Mirrors shop-enquiry/provision-account.ts · kept broad so a message
// copy change in supabase-js doesn't silently start creating duplicate
// accounts.
const EMAIL_EXISTS_PATTERN =
  /already registered|already (been )?used|user already exists|email_exists|email address.*already/i;

/** Cryptographically strong random password. 32 bytes of entropy encoded
 *  as base64 (≈43 chars). The buyer never sees this; they recover access
 *  via the /sign-in email magic-link flow. */
function generateRandomPassword(): string {
  return randomBytes(32).toString("base64");
}

export async function provisionCartCheckoutAccount(
  input: ProvisionAndSignInInput,
): Promise<ProvisionAndSignInResult> {
  const supabase = await nexAppSsrServerClient();
  const password = generateRandomPassword();

  // signUp via the SSR server client · Supabase writes the session
  // cookies onto the outgoing response via the cookie adapter in
  // nexAppSsrServerClient. After this call the buyer is signed in.
  // Minimal user_metadata · identity only. The order's phone, country,
  // delivery address, buyer notes and cart snapshot are NEVER written
  // here · they travel exclusively inside the end-to-end-encrypted
  // peer-message body that the browser emits after this call returns.
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password,
    options: {
      data: {
        nex_source: "guest_cart_checkout",
        display_name: input.displayName,
        created_at_iso: new Date().toISOString(),
      },
    },
  });

  if (error) {
    const msg = error.message ?? "";
    if (EMAIL_EXISTS_PATTERN.test(msg)) {
      return { outcome: "pre_existing_auth_user" };
    }
    return { outcome: "error", message: msg };
  }

  const user = data.user;
  if (!user) {
    return { outcome: "error", message: "signUp returned no user" };
  }

  // Link a nex_account row via admin. The resolveFromUser path in
  // session.ts would auto-create one if missing, but it would use a
  // less-informative display name (email prefix / nex-user-xxxx) ·
  // the buyer typed their real name on the form, so we honour it.
  //
  // Use ON CONFLICT DO NOTHING semantics defensively — if a parallel
  // SSR request (e.g. middleware already resolved the session) raced
  // in and created the row via resolveFromUser, we accept that row
  // and update its display_name.
  const existing = await nexSupabaseAdmin
    .from("nex_account")
    .select("id")
    .eq("supabase_user_id", user.id)
    .maybeSingle<{ id: string }>();

  if (existing.data?.id) {
    // Row already present (race or resumed session) · bring the display
    // name into sync with what the buyer typed on checkout.
    await nexSupabaseAdmin
      .from("nex_account")
      .update({ display_name: input.displayName })
      .eq("id", existing.data.id);
    return { outcome: "created", accountId: existing.data.id };
  }

  const { data: account, error: insertErr } = await nexSupabaseAdmin
    .from("nex_account")
    .insert({ supabase_user_id: user.id, display_name: input.displayName })
    .select("id")
    .maybeSingle<{ id: string }>();

  if (insertErr || !account) {
    return {
      outcome: "error",
      message: insertErr?.message ?? "nex_account insert returned no row",
    };
  }

  return { outcome: "created", accountId: account.id };
}
