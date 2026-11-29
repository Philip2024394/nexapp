// tests/e2e/xrated-chat-checkout-guest-smoke.spec.ts
//
// Step 1 end-to-end sandbox verification for the X-Rated Tool Belts
// chat-checkout flow (owner directive 2026-11-29).
// ---------------------------------------------------------------------
// Covers the five mandated scenarios:
//   1. Happy path · guest-with-no-session completes checkout against
//      the live X-Rated storefront, the server mints a new NEX account
//      from the form details, and the cart_order lands as a
//      nex_peer_message in the owner's (xratedtrades) conversation.
//   2. Invalid email · HTML5 email validation + server fallback must
//      reject `not-an-email` without creating any auth.users row.
//   3. Missing address · submit button must be disabled when the
//      required address textarea is empty; no account is created.
//   4. Idempotency · the sealed partial-unique index
//      `uq_nex_peer_message_send_intent` must refuse a duplicate
//      (sender_account_id, send_intent_id) pair.
//   5. Non-X-Rated shop · checkout sheet must retain the original
//      payment-picker behaviour and NOT render the email field for a
//      different shop's cart.
//
// Sandbox-only. The harness module `_fixtures/sandbox-test-harness.ts`
// enforces hard-stop against the sealed prod ref `ijvqdvsvwtwxzcqmoqit`
// via `assertSandboxRef()`. Teardown removes only auth users this spec
// created (`e2e-xrated-*@sandbox.invalid`) · the FK graph cascades
// nex_account → nex_peer_conversation → nex_peer_message so the chat
// rows are reclaimed implicitly.
//
// This spec was authored for the owner-sealed brief "NEX — X-RATED CHAT
// CHECKOUT STEP 1: SANDBOX END-TO-END VERIFICATION" (2026-11-29).
// Operating boundaries honoured: no prod access · no migration · no
// Stripe/PayPal · no commits · no pushes.

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  assertSandboxRef,
  createTestAccount,
  createTestBusiness,
  createTestProduct,
  supabaseAdmin,
  teardownAll,
  withPgClient,
  type FixtureHandle,
} from "./_fixtures/sandbox-test-harness";

// Authoritative seed values — confirmed by live sandbox query at author
// time. shop_id / owner_account_id are 2222…99902 / 8888…88888 per
// `scripts/_verify-xrated-chat-wiring-2026-11-28.mjs` + the chain:
// nex_business.slug='x-rated-tool-belts' → owner_account_id →
// nex_account.chosen_handle='xratedtrades'.
const XRATED = {
  shop_id: "22222222-2222-4222-8222-222222299902",
  shop_slug: "x-rated-tool-belts",
  shop_display_name: "X-Rated Tool Belts",
  shop_owner_account_id: "88888888-8888-4888-8888-888888888888",
  product_id: "7fe7b701-11b3-4949-a43a-47c7570998f7",
  product_name: "Tool Rig Bag",
  price_pence: 750,
  currency: "GBP",
} as const;

const CART_STORAGE_KEY = "nex_cart_v1";

/** Build a single localStorage cart line for a shop. The on-page cart
 *  client reads this key directly · no server round-trip. */
function buildCartItem(opts: {
  shop_id: string;
  shop_slug: string;
  shop_owner_account_id: string;
  shop_display_name: string;
  product_id: string;
  name: string;
  price_pence: number;
  currency: string;
}) {
  return {
    key: randomUUID(),
    kind: "product" as const,
    id: opts.product_id,
    shop_id: opts.shop_id,
    shop_slug: opts.shop_slug,
    shop_owner_account_id: opts.shop_owner_account_id,
    shop_display_name: opts.shop_display_name,
    name: opts.name,
    price_pence: opts.price_pence,
    currency: opts.currency,
    image_url: null,
    quantity: 1,
    variants: [],
    added_at: Date.now(),
  };
}

/** Seed one localStorage cart line and open the cart page. We navigate
 *  to the shop's storefront first so the origin that owns the cart
 *  localStorage key is the same origin we read it from later. */
async function seedCartAndOpenCartPage(
  page: import("@playwright/test").Page,
  item: ReturnType<typeof buildCartItem>,
): Promise<void> {
  // Any same-origin page works; the storefront is the realistic entry.
  await page.goto("/nex-native/x-rated-tool-belts", {
    waitUntil: "domcontentloaded",
  });
  await page.evaluate(
    (payload) => {
      window.localStorage.setItem(
        "nex_cart_v1",
        JSON.stringify(payload.lines),
      );
    },
    { lines: [item] },
  );
  await page.goto("/nex-native/cart", { waitUntil: "domcontentloaded" });
}

// Isolation: each test runs in a fresh browser context with no stored
// auth. Playwright's default behaviour is already context-per-test, but
// we additionally clear storageState so stray cookies from prior runs
// cannot sneak in.
test.use({ storageState: { cookies: [], origins: [] } });

// Superseded 2026-11-30 by the Universal Chat-Based Order Submission
// directive. The X-Rated-specific sheet + `sendCartOrderAction` server
// action are no longer part of the checkout flow · the universal
// encrypted path handles every shop. Replacement coverage lives in
// `tests/e2e/universal-chat-checkout-guest-smoke.spec.ts`. The file is
// retained for history but all tests are skipped so Playwright does
// not report ghosts.
test.describe.skip("X-Rated chat-checkout · guest smoke (SUPERSEDED)", () => {
  // Emails created across tests · removed in afterAll so the sandbox
  // stays clean. Auth user delete cascades nex_account, which cascades
  // nex_peer_message + nex_peer_conversation (mig 047).
  const createdEmails: string[] = [];
  const createdFixtureHandles: FixtureHandle[] = [];

  test.afterAll(async () => {
    assertSandboxRef();
    if (createdEmails.length > 0) {
      const sb = supabaseAdmin();
      // Paginate through auth.users to find and delete our fixture rows.
      // Email matching is an exact-string case-insensitive comparison;
      // we never delete anything we did not create in this run.
      let page = 1;
      const perPage = 200;
      const toDelete: string[] = [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      type Resp = { data?: { users?: Array<{ id: string; email?: string | null }> }; error?: { message: string } | null };
      // Guard against infinite loops with a hard cap.
      for (let i = 0; i < 20; i++) {
        const resp = (await sb.auth.admin.listUsers({ page, perPage })) as unknown as Resp;
        if (resp.error) break;
        const users = resp.data?.users ?? [];
        if (users.length === 0) break;
        for (const u of users) {
          if (
            u.email &&
            createdEmails.some(
              (e) => e.toLowerCase() === (u.email ?? "").toLowerCase(),
            )
          ) {
            toDelete.push(u.id);
          }
        }
        if (users.length < perPage) break;
        page += 1;
      }
      for (const id of toDelete) {
        try {
          await sb.auth.admin.deleteUser(id);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(
            `[teardown] auth.admin.deleteUser failed for one fixture · ${(err as Error).message}`,
          );
        }
      }
    }
    if (createdFixtureHandles.length > 0) {
      await teardownAll(createdFixtureHandles);
    }
  });

  // --------------------------------------------------------------------
  // 1 · HAPPY PATH
  // --------------------------------------------------------------------
  test("happy path · guest fills checkout → NEX account minted → cart lands in xratedtrades chat", async ({
    page,
  }) => {
    assertSandboxRef();
    test.setTimeout(90_000);

    // Baseline: how many cart_order messages exist in any X-Rated
    // conversation right now. After the test, count must be +1.
    const baseline = await withPgClient(async (c) => {
      const r = await c.query(
        `SELECT count(*)::int AS n
           FROM nex_peer_message m
           JOIN nex_peer_conversation c ON c.id = m.conversation_id
          WHERE m.attachment_type = 'cart_order'
            AND (c.participant_a_id = $1 OR c.participant_b_id = $1)`,
        [XRATED.shop_owner_account_id],
      );
      return r.rows[0].n as number;
    });

    // Seed cart + navigate
    const item = buildCartItem({
      shop_id: XRATED.shop_id,
      shop_slug: XRATED.shop_slug,
      shop_owner_account_id: XRATED.shop_owner_account_id,
      shop_display_name: XRATED.shop_display_name,
      product_id: XRATED.product_id,
      name: XRATED.product_name,
      price_pence: XRATED.price_pence,
      currency: XRATED.currency,
    });
    await seedCartAndOpenCartPage(page, item);

    // The cart page renders one Checkout → button per shop group. Only
    // one shop in the cart → first() match is the X-Rated group.
    const checkoutButton = page.getByRole("button", { name: /Checkout/ }).first();
    await expect(checkoutButton).toBeVisible({ timeout: 10_000 });
    await checkoutButton.click();

    // X-Rated sheet surface assertions
    const emailField = page.locator("#co-email");
    const addressField = page.locator("#co-xrated-address");
    await expect(emailField).toBeVisible({ timeout: 5_000 });
    await expect(addressField).toBeVisible();
    // Payment picker label must NOT be rendered in X-Rated mode
    await expect(page.locator("text=Preferred payment")).toHaveCount(0);

    const ts = Date.now().toString(36);
    const randTail = Math.random().toString(36).slice(2, 8);
    const email = `e2e-xrated-${ts}-${randTail}@sandbox.invalid`;
    const displayName = `E2E Guest ${ts}`;
    createdEmails.push(email);

    await page.fill("#co-name", displayName);
    await emailField.fill(email);
    await page.fill("#co-phone", "+44 7700 900123");
    await addressField.fill(
      "12 Oxford Street, London W1D 1AN, United Kingdom",
    );

    const submitBtn = page.getByRole("button", {
      name: /Send order to X-Rated Belts chat/,
    });
    await expect(submitBtn).toBeEnabled();

    // Submit and wait for redirect to the owner conversation thread
    await Promise.all([
      page.waitForURL(/\/nex-native\/chat\/peer\/.+cart_sent=1/, {
        timeout: 30_000,
      }),
      submitBtn.click(),
    ]);
    expect(page.url()).toContain(
      `/nex-native/chat/peer/${XRATED.shop_owner_account_id}`,
    );

    // Authenticated session established?
    const cookies = await page.context().cookies();
    const sbCookie = cookies.find((c) => /sb-.*-auth-token/.test(c.name));
    expect(
      sbCookie,
      "signUp via SSR client must write a Supabase auth cookie",
    ).toBeTruthy();

    // DB post-conditions
    await withPgClient(async (c) => {
      // 1. auth.users row for this email
      const auth = await c.query(
        `SELECT id, phone, raw_user_meta_data
           FROM auth.users WHERE email = $1`,
        [email],
      );
      expect(auth.rowCount).toBe(1);
      // Identity Doctrine · phone MUST NOT live on auth.users.phone
      expect(auth.rows[0].phone == null || auth.rows[0].phone === "").toBe(
        true,
      );
      const meta = auth.rows[0].raw_user_meta_data ?? {};
      expect(meta.nex_source).toBe("guest_cart_checkout");
      expect(meta.visitor_phone).toBe("+44 7700 900123");
      expect(meta.display_name).toBe(displayName);
      expect(meta.created_via_shop_business_id).toBe(XRATED.shop_id);

      // 2. nex_account row with submitted display name
      const acct = await c.query(
        `SELECT id, display_name, supabase_user_id
           FROM nex_account WHERE supabase_user_id = $1`,
        [auth.rows[0].id],
      );
      expect(acct.rowCount).toBe(1);
      expect(acct.rows[0].display_name).toBe(displayName);

      const buyerAccountId = acct.rows[0].id as string;

      // 3. cart_order peer message between buyer + xratedtrades, sent
      //    by buyer. attachment_meta must carry the Tool Rig Bag item.
      const msg = await c.query(
        `SELECT m.id,
                m.attachment_type,
                m.attachment_meta,
                m.sender_account_id,
                m.send_intent_id,
                c.participant_a_id,
                c.participant_b_id
           FROM nex_peer_message m
           JOIN nex_peer_conversation c ON c.id = m.conversation_id
          WHERE m.attachment_type = 'cart_order'
            AND m.sender_account_id = $1
            AND (c.participant_a_id = $2 OR c.participant_b_id = $2)`,
        [buyerAccountId, XRATED.shop_owner_account_id],
      );
      expect(
        msg.rowCount,
        "exactly one cart_order message from buyer to X-Rated owner",
      ).toBe(1);

      const amRaw = msg.rows[0].attachment_meta;
      const am =
        typeof amRaw === "string" ? JSON.parse(amRaw) : (amRaw ?? {});
      expect(am).toBeTruthy();
      // The snapshot may be namespaced under cart_order or at top level
      // depending on sendCartOrderAction's serialiser. Either shape is
      // acceptable so long as the Tool Rig Bag id + currency are present.
      const snapshotJson = JSON.stringify(am);
      expect(snapshotJson).toContain(XRATED.product_id);
      expect(snapshotJson).toContain(XRATED.currency);

      // 4. Message count for X-Rated owner cart_order inbox is exactly
      //    baseline + 1.
      const after = await c.query(
        `SELECT count(*)::int AS n
           FROM nex_peer_message m
           JOIN nex_peer_conversation c ON c.id = m.conversation_id
          WHERE m.attachment_type = 'cart_order'
            AND (c.participant_a_id = $1 OR c.participant_b_id = $1)`,
        [XRATED.shop_owner_account_id],
      );
      expect(after.rows[0].n).toBe(baseline + 1);

      // 5. idempotency witness — send_intent_id must be populated so
      //    the sealed partial-unique index can act.
      expect(msg.rows[0].send_intent_id).toBeTruthy();
    });
  });

  // --------------------------------------------------------------------
  // 2 · INVALID EMAIL REJECTION
  // --------------------------------------------------------------------
  test("invalid email · form does not submit · no account created", async ({
    page,
  }) => {
    assertSandboxRef();
    test.setTimeout(60_000);
    const item = buildCartItem({
      shop_id: XRATED.shop_id,
      shop_slug: XRATED.shop_slug,
      shop_owner_account_id: XRATED.shop_owner_account_id,
      shop_display_name: XRATED.shop_display_name,
      product_id: XRATED.product_id,
      name: XRATED.product_name,
      price_pence: XRATED.price_pence,
      currency: XRATED.currency,
    });
    await seedCartAndOpenCartPage(page, item);
    await page.getByRole("button", { name: /Checkout/ }).first().click();
    await expect(page.locator("#co-email")).toBeVisible();

    const badEmail = "not-an-email";
    await page.fill("#co-name", "Bad Email Buyer");
    await page.fill("#co-email", badEmail);
    await page.fill(
      "#co-xrated-address",
      "99 Nowhere Lane, Dublin, Ireland",
    );

    // Even though client disables submit on invalid email, the HTML5
    // input[type="email"] + required will block navigation on click.
    // We stay on the cart URL.
    const submit = page.getByRole("button", {
      name: /Send order to X-Rated Belts chat/,
    });
    // canSend === false when email regex fails, so button must be disabled
    await expect(submit).toBeDisabled();

    // Try force-clicking anyway (via dispatchEvent bypassing disabled) to
    // guarantee the server would not create a row even if the client
    // state were tampered.
    await page.evaluate(() => {
      const btn = document.querySelector(
        'button[type="submit"]',
      ) as HTMLButtonElement | null;
      if (btn) {
        btn.disabled = false;
      }
    });
    // Click; HTML5 required+type=email on #co-email will prevent submit
    // in Chromium.
    await submit.click().catch(() => undefined);
    await page.waitForTimeout(800);

    // Still on /nex-native/cart — server was not reached with a valid
    // payload so no auth user was minted.
    expect(page.url()).toContain("/nex-native/cart");
    expect(page.url()).not.toContain("/chat/peer/");

    // DB: no auth.users row with that garbage email
    const count = await withPgClient(async (c) => {
      const r = await c.query(
        `SELECT count(*)::int AS n FROM auth.users WHERE email = $1`,
        [badEmail],
      );
      return r.rows[0].n as number;
    });
    expect(count).toBe(0);
  });

  // --------------------------------------------------------------------
  // 3 · MISSING ADDRESS REJECTION
  // --------------------------------------------------------------------
  test("missing address · submit button disabled · no account created", async ({
    page,
  }) => {
    assertSandboxRef();
    test.setTimeout(60_000);
    const item = buildCartItem({
      shop_id: XRATED.shop_id,
      shop_slug: XRATED.shop_slug,
      shop_owner_account_id: XRATED.shop_owner_account_id,
      shop_display_name: XRATED.shop_display_name,
      product_id: XRATED.product_id,
      name: XRATED.product_name,
      price_pence: XRATED.price_pence,
      currency: XRATED.currency,
    });
    await seedCartAndOpenCartPage(page, item);
    await page.getByRole("button", { name: /Checkout/ }).first().click();
    await expect(page.locator("#co-email")).toBeVisible();

    const ts = Date.now().toString(36);
    const email = `e2e-xrated-noaddr-${ts}@sandbox.invalid`;
    // Not pushing to createdEmails · we expect this one NOT to exist in DB.
    await page.fill("#co-name", "No Address Buyer");
    await page.fill("#co-email", email);
    // address deliberately left empty

    const submit = page.getByRole("button", {
      name: /Send order to X-Rated Belts chat/,
    });
    await expect(submit).toBeDisabled();

    const n = await withPgClient(async (c) => {
      const r = await c.query(
        `SELECT count(*)::int AS n FROM auth.users WHERE email = $1`,
        [email],
      );
      return r.rows[0].n as number;
    });
    expect(n).toBe(0);
  });

  // --------------------------------------------------------------------
  // 4 · IDEMPOTENCY · DB-level unique constraint witness
  // --------------------------------------------------------------------
  // The sealed partial-unique index
  // `uq_nex_peer_message_send_intent (sender_account_id, send_intent_id)`
  // is what makes a replayed form POST idempotent. A duplicate direct
  // INSERT with the same pair must fail with 23505 (unique_violation).
  //
  // This is a DB-level witness · it proves the enforcement layer that
  // would reject a replayed server-action POST is present and
  // functional. Re-firing a Next.js server action from a browser
  // requires replaying the opaque Next-Action signature which is
  // intentionally un-public API · the DB witness is the honest proof.
  test("idempotency · duplicate (sender, send_intent_id) INSERT fails", async () => {
    assertSandboxRef();
    test.setTimeout(30_000);

    // Pick any real account_id we can read (the X-Rated owner is fine
    // as a sender surrogate for the constraint test · we never post
    // this message to anyone, we just attempt two INSERTs to prove the
    // constraint, both of which are cleaned up in a transaction we
    // deliberately rollback).
    const senderAccountId = XRATED.shop_owner_account_id;
    const intent = randomUUID();

    await withPgClient(async (c) => {
      // Need a conversation row the sender is a participant in. Any
      // conversation referencing the X-Rated owner works. Pick the most
      // recent.
      const convR = await c.query(
        `SELECT id FROM nex_peer_conversation
          WHERE participant_a_id = $1 OR participant_b_id = $1
          ORDER BY created_at DESC LIMIT 1`,
        [senderAccountId],
      );
      if (convR.rowCount === 0) {
        test.skip(
          true,
          "no existing conversation for X-Rated owner · idempotency witness requires one",
        );
        return;
      }
      const conversationId = convR.rows[0].id as string;

      await c.query("BEGIN");
      try {
        // First INSERT · succeeds
        await c.query(
          `INSERT INTO nex_peer_message
             (conversation_id, sender_account_id, body, sent_at,
              encrypted, send_intent_id, attachment_type)
           VALUES ($1, $2, $3, now(), false, $4, 'cart_order')`,
          [conversationId, senderAccountId, "idempotency witness #1", intent],
        );

        // Second INSERT with SAME (sender_account_id, send_intent_id)
        // must fail with 23505
        let err: Error | null = null;
        try {
          await c.query(
            `INSERT INTO nex_peer_message
               (conversation_id, sender_account_id, body, sent_at,
                encrypted, send_intent_id, attachment_type)
             VALUES ($1, $2, $3, now(), false, $4, 'cart_order')`,
            [
              conversationId,
              senderAccountId,
              "idempotency witness #2",
              intent,
            ],
          );
        } catch (e) {
          err = e as Error;
        }
        expect(err, "duplicate must raise").not.toBeNull();
        // Postgres `unique_violation` SQLSTATE
        expect(String(err)).toMatch(/duplicate key|unique/i);
      } finally {
        await c.query("ROLLBACK");
      }
    });
  });

  // --------------------------------------------------------------------
  // 5 · NON-X-RATED SHOP RETAINS ORIGINAL BEHAVIOUR
  // --------------------------------------------------------------------
  test("non-X-Rated shop · checkout sheet retains original behaviour (no email field, payment-settle copy)", async ({
    page,
  }) => {
    assertSandboxRef();
    test.setTimeout(90_000);

    // Create a one-off fixture business + product in sandbox. Teardown
    // handles delete via afterAll.
    const owner = await createTestAccount("xrated-neg");
    const business = await createTestBusiness(owner, { label: "xrated-neg" });
    const product = await createTestProduct(business, {
      name: `${"e2e-fixture-neg-product"}-${Date.now().toString(36)}`,
      pricePence: 499,
      currency: "GBP",
      status: "live",
    });
    createdFixtureHandles.push(product, business, owner);

    const item = buildCartItem({
      shop_id: business.businessId,
      shop_slug: business.slug,
      shop_owner_account_id: owner.nexAccountId,
      shop_display_name: business.displayName,
      product_id: product.productId,
      name: product.name,
      price_pence: 499,
      currency: "GBP",
    });

    // Navigate to any same-origin page so localStorage can be seeded,
    // then open the cart.
    await page.goto("/nex-native/cart", { waitUntil: "domcontentloaded" });
    await page.evaluate(
      (lines) => {
        window.localStorage.setItem("nex_cart_v1", JSON.stringify(lines));
      },
      [item],
    );
    await page.reload({ waitUntil: "domcontentloaded" });

    await page
      .getByRole("button", { name: /Checkout/ })
      .first()
      .click();

    // Non-X-Rated branch must NOT render the email field or single
    // address textarea.
    await expect(page.locator("#co-email")).toHaveCount(0);
    await expect(page.locator("#co-xrated-address")).toHaveCount(0);

    // The non-X-Rated submit button label does NOT include "X-Rated
    // Belts chat" and the footer copy does NOT mention "Delivery
    // calculated by X-Rated Belts in chat".
    await expect(
      page.getByRole("button", { name: /Send order to X-Rated Belts chat/ }),
    ).toHaveCount(0);
    await expect(
      page.locator(
        "text=Delivery calculated by X-Rated Belts in chat after order review",
      ),
    ).toHaveCount(0);
    // Preserved copy is still present for non-X-Rated shops. The phrase
    // appears twice in the sheet (header footer + settle line); use
    // .first() so this is not a strict-mode violation.
    await expect(
      page.locator("text=NEX never handles payments").first(),
    ).toBeVisible();
  });
});
