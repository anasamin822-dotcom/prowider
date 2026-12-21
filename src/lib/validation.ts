import { z } from "zod";

export const leadInputSchema = z.object({
  customerName: z.string().trim().min(2, "Enter the customer's name").max(120),
  mobile: z
    .string()
    .trim()
    .min(7, "Enter a valid mobile number")
    .max(20)
    .regex(/^[0-9+\-\s()]+$/, "Mobile number can only contain digits, spaces, +, - and brackets"),
  city: z.string().trim().min(2, "Enter the city").max(80),
  serviceId: z.coerce.number().int().positive("Choose a service"),
  description: z.string().trim().min(10, "Describe the requirement in at least 10 characters").max(2000),
});

export type LeadInput = z.infer<typeof leadInputSchema>;

/** Digits only, last 10 digits, so +91 98290 12345 and 9829012345 are the same enquiry. */
export function normalizeMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export const webhookPayloadSchema = z.object({
  event_id: z.string().trim().min(1).max(120),
  payment_id: z.coerce.number().int().positive(),
  provider_id: z.coerce.number().int().positive(),
  status: z.enum(["success", "failed"]),
  amount: z.coerce.number().nonnegative().optional(),
  reason: z.string().max(300).optional(),
});
