import { describe, expect, it } from "vitest";
import { getEmailAuthRedirectUrl } from "@/lib/supabase/redirect-url";

describe("email auth redirect URL", () => {
  it("uses the configured production site URL instead of an internal request origin", () => {
    expect(getEmailAuthRedirectUrl("http://localhost:3000", "https://shiftnear.vercel.app/"))
      .toBe("https://shiftnear.vercel.app/auth/callback");
  });

  it("falls back to the request origin for local and preview deployments without a site URL", () => {
    expect(getEmailAuthRedirectUrl("http://localhost:3000", " "))
      .toBe("http://localhost:3000/auth/callback");
    expect(getEmailAuthRedirectUrl("https://shiftnear-preview.vercel.app", null))
      .toBe("https://shiftnear-preview.vercel.app/auth/callback");
  });
});
