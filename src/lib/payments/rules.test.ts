import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { nextPaymentStatus, verifyWebhookSignature } from "@/lib/payments/rules";

describe("direct payments and webhook security", () => {
  it("enforces employer mark_paid and worker confirm_receipt transitions", () => {
    expect(nextPaymentStatus("PENDING", "mark_paid", "employer")).toBe("PAID");
    expect(nextPaymentStatus("PENDING", "mark_paid", "worker")).toBeNull();
    expect(nextPaymentStatus("PAID", "confirm_receipt", "worker")).toBe("SETTLED");
    expect(nextPaymentStatus("PAID", "confirm_receipt", "employer")).toBeNull();
  });

  it("verifies HMAC-SHA256 signed payment webhooks", () => {
    const secret = "test_webhook_secret_123";
    const body = JSON.stringify({ paymentId: "pay-1", status: "SETTLED" });
    const sig = createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyWebhookSignature(body, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyWebhookSignature(body, "sha256=invalid", secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, undefined)).toBe(false);
  });
});
