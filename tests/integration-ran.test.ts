import { expect, it } from "vitest";

// The integration files skip themselves without keys. In CI that would be a silent green.
it.runIf(process.env.REQUIRE_INTEGRATION === "1")(
  "the keys for the integration tests are present and point to a local database",
  () => {
    for (const name of [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "BRIDGE_KEK",
      "BRIDGE_ED25519_PRIVATE_KEY",
      "TOMBSTONE_HMAC_KEY",
    ])
      expect(process.env[name], name).toBeTruthy();
    expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname).toMatch(
      /^(127\.0\.0\.1|localhost)$/,
    );
  },
);
