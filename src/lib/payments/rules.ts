import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { PaymentStatus, UserRole } from "@/types/database";

export const createPaymentSchema = z.object({
  assignmentId: z.string().uuid(),
  amountDue: z.number().min(1).max(1_000_000),
  amountPaid: z.number().min(0).max(1_000_000),
  paymentMethod: z.enum(["CASH", "UPI", "BANK_TRANSFER", "OTHER"]),
  referenceNote: z.string().trim().max(240).nullable().optional(),
  markPaid: z.boolean().default(true),
});

export const confirmPaymentSchema = z.object({
  action: z.enum(["confirm_receipt", "mark_paid", "dispute", "settle"]),
  amountPaid: z.number().min(0).max(1_000_000).optional(),
  referenceNote: z.string().trim().max(240).optional(),
  disputeReason: z.string().trim().min(5).max(500).optional(),
});

export function nextPaymentStatus(
  current: PaymentStatus,
  action: "confirm_receipt" | "mark_paid" | "dispute" | "settle",
  actorRole: UserRole,
): PaymentStatus | null {
  if (action === "mark_paid" && actorRole === "employer" && (current === "NOT_STARTED" || current === "PENDING")) {
    return "PAID";
  }
  if (action === "confirm_receipt" && actorRole === "worker" && (current === "PAID" || current === "PENDING")) {
    return "SETTLED";
  }
  if (action === "settle" && actorRole === "admin" && (current === "PAID" || current === "DISPUTED" || current === "SETTLEMENT_PENDING")) {
    return "SETTLED";
  }
  if (action === "dispute" && (actorRole === "worker" || actorRole === "employer") && current !== "SETTLED") {
    return "DISPUTED";
  }
  return null;
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const cleanHeader = signatureHeader.replace(/^sha256=/i, "");
  if (expected.length !== cleanHeader.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(cleanHeader));
}
