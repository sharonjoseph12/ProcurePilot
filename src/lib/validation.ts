import { z } from "zod";
import { parsePercentToBp, parseQuantity, parseRupeesToPaise } from "./money";

const optionalText = (max: number) => z.string().trim().max(max).default("");

const optionalMoney = (label: string) =>
  z
    .string()
    .trim()
    .max(40)
    .default("")
    .refine((value) => value === "" || parseRupeesToPaise(value) !== null, `Enter a valid ${label}`)
    .transform((value) => (value === "" ? null : parseRupeesToPaise(value)));

const requiredMoney = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}`)
    .max(40)
    .refine((value) => (parseRupeesToPaise(value) ?? 0) > 0, `Enter a ${label} greater than zero`)
    .transform((value) => parseRupeesToPaise(value) as number);

const quantityField = z
  .string()
  .trim()
  .min(1, "Enter the quantity")
  .refine((value) => parseQuantity(value) !== null, "Enter a whole quantity greater than zero")
  .transform((value) => parseQuantity(value) as number);

const optionalInteger = (label: string) =>
  z
    .string()
    .trim()
    .max(20)
    .default("")
    .refine(
      (value) => value === "" || (/^\d[\d,]*$/.test(value) && Number(value.replace(/,/g, "")) > 0),
      `Enter a valid ${label}`,
    )
    .transform((value) => (value === "" ? null : Number(value.replace(/,/g, ""))));

const optionalDate = z
  .string()
  .trim()
  .max(10)
  .default("")
  .refine(
    (value) =>
      value === "" ||
      (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime())),
    "Enter a valid date",
  )
  .transform((value) => (value === "" ? null : value));

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email");

const gstinField = z
  .string()
  .trim()
  .toUpperCase()
  .max(15)
  .default("")
  .refine((value) => value === "" || /^[0-9A-Z]{15}$/.test(value), "GSTIN must be 15 characters");

export const registerSchema = z
  .object({
    orgName: z.string().trim().min(2, "Enter your business name").max(120),
    name: z.string().trim().min(2, "Enter your name").max(80),
    email: z.email("Enter a valid email").max(254),
    password: z.string().min(10, "Use at least 10 characters").max(200),
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.email("Enter a valid email").max(254),
  password: z.string().min(1, "Enter your password").max(200),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Enter the supplier name").max(160),
  contactName: optionalText(120),
  phone: optionalText(40),
  email: emailField.default(""),
  city: optionalText(80),
  state: optionalText(80),
  categories: optionalText(240),
  gstin: gstinField,
  verification: z.enum(["unverified", "verified"]).default("unverified"),
  notes: optionalText(2000),
});

export const requirementSchema = z.object({
  title: z.string().trim().min(2, "Enter a title").max(120),
  rawText: optionalText(5000),
  productName: z.string().trim().min(2, "Enter the product").max(120),
  specs: optionalText(400),
  quantity: quantityField,
  unit: z.string().trim().min(1).max(20).default("pcs"),
  targetUnitPrice: optionalMoney("target price"),
  maxUnitPrice: optionalMoney("maximum price"),
  deliveryBy: optionalDate,
  deliveryLocation: optionalText(120),
  qualityNotes: optionalText(400),
});

export const requirementStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum([
    "draft",
    "sourcing",
    "quoted",
    "negotiating",
    "approved",
    "closed",
    "cancelled",
  ]),
});

export const quoteSchema = z.object({
  requirementId: z.string().min(1),
  supplierId: z.string().min(1, "Choose a supplier"),
  rawText: optionalText(5000),
  unitPrice: requiredMoney("unit price"),
  gstRate: z
    .string()
    .trim()
    .max(10)
    .default("0")
    .refine(
      (value) => value === "" || parsePercentToBp(value) !== null,
      "Enter a valid GST rate",
    )
    .transform((value) => parsePercentToBp(value) ?? 0),
  gstIncluded: z.preprocess(
    (value) => value === "on" || value === "true" || value === true,
    z.boolean(),
  ),
  transport: optionalMoney("freight amount"),
  packaging: optionalMoney("packaging amount"),
  other: optionalMoney("other charge"),
  deliveryDays: optionalInteger("delivery days"),
  paymentTerms: optionalText(160),
  moq: optionalInteger("MOQ"),
  validity: optionalDate,
  specsNote: optionalText(300),
});

export const outreachDraftSchema = z.object({
  requirementId: z.string().min(1),
  supplierId: z.string().min(1, "Choose a supplier"),
  channel: z.enum(["whatsapp", "email", "phone"]),
});

export const outreachUpdateSchema = z.object({
  id: z.string().min(1),
  message: z.string().trim().min(1, "Message cannot be empty").max(4000),
  status: z.enum(["drafted", "sent", "responded", "no_response"]),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Enter the business name").max(120),
  industry: optionalText(120),
  city: optionalText(80),
  state: optionalText(80),
  gstin: gstinField,
  approvalThreshold: optionalMoney("approval threshold"),
});

export const startNegotiationSchema = z.object({
  quoteId: z.string().min(1),
  targetUnitPrice: optionalMoney("target price"),
  maxUnitPrice: optionalMoney("walk-away price"),
  openingUnitPrice: optionalMoney("opening offer"),
});

export const updateStrategySchema = z.object({
  negotiationId: z.string().min(1),
  targetUnitPrice: requiredMoney("target unit price"),
  maxUnitPrice: optionalMoney("walk-away unit price"),
  openingUnitPrice: requiredMoney("opening unit price"),
});

const nonNegativeMoney = (label: string) =>
  z
    .string()
    .trim()
    .max(40)
    .default("")
    .refine(
      (value) => value === "" || parseRupeesToPaise(value) !== null,
      `Enter a valid ${label}`,
    )
    .transform((value) => (value === "" ? 0 : (parseRupeesToPaise(value) as number)));

const optionalNonNegativeInteger = (label: string) =>
  z
    .string()
    .trim()
    .max(20)
    .default("")
    .refine(
      (value) => value === "" || (/^\d[\d,]*$/.test(value) && Number(value.replace(/,/g, "")) >= 0),
      `Enter a valid ${label}`,
    )
    .transform((value) => (value === "" ? null : Number(value.replace(/,/g, ""))));

export const negotiationRoundSchema = z.object({
  negotiationId: z.string().min(1),
  actor: z.enum(["buyer", "supplier"]),
  kind: z.enum(["counteroffer", "supplier_offer", "note"]),
  unitPrice: requiredMoney("unit price"),
  transport: nonNegativeMoney("freight amount"),
  packaging: nonNegativeMoney("packaging amount"),
  other: nonNegativeMoney("other charge"),
  deliveryDays: optionalInteger("delivery days"),
  paymentTerms: optionalText(160),
  creditDays: optionalNonNegativeInteger("credit days"),
  moq: optionalInteger("MOQ"),
  qualityTerms: optionalText(300),
  message: optionalText(4000),
  rationale: optionalText(500),
});

export const submitAgreementSchema = z.object({
  negotiationId: z.string().optional().default(""),
  quoteId: z.string().optional().default(""),
  overrideReason: optionalText(500),
  outcomeNote: optionalText(500),
});

export const closeNegotiationSchema = z.object({
  negotiationId: z.string().min(1),
  status: z.enum(["walked_away", "rejected"]),
  outcomeNote: optionalText(500),
});

export const reopenNegotiationSchema = z.object({
  negotiationId: z.string().min(1),
  outcomeNote: optionalText(500),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: z.string().min(10, "Use at least 10 characters").max(200),
    confirmPassword: z.string().min(1, "Confirm the new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type FormResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

export function parseForm<T>(schema: z.ZodType<T>, formData: FormData): FormResult<T> {
  const result = schema.safeParse(Object.fromEntries(formData));
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return {
    ok: false,
    error: result.error.issues[0]?.message ?? "Check the form and try again.",
    fieldErrors,
  };
}
