import { z } from "zod";
import { parsePercentToBp, parseQuantity, parseRupeesToPaise } from "./money";

const optionalText = (max: number) => z.string().trim().max(max).default("");

const isCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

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
    (value) => value === "" || isCalendarDate(value),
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

export const outreachFollowUpSchema = z.object({
  outreachId: z.string().min(1),
  submissionId: z.uuid(),
  channel: outreachDraftSchema.shape.channel,
  notes: optionalText(500),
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

const requiredDate = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}`)
    .max(10)
    .refine(
      (value) => isCalendarDate(value),
      `Enter a valid ${label}`,
    );

export const createPurchaseOrderSchema = z.object({
  negotiationId: z.string().min(1),
  promisedDeliveryDate: optionalDate,
  deliveryLocation: optionalText(120),
  notes: optionalText(1000),
});

export const updatePurchaseOrderSchema = z.object({
  poId: z.string().min(1),
  promisedDeliveryDate: optionalDate,
  deliveryLocation: optionalText(120),
  notes: optionalText(1000),
});

export const poActionSchema = z.object({
  poId: z.string().min(1),
  action: z.enum(["issue", "approve", "acknowledge", "complete", "cancel"]),
});

export const deliverySchema = z.object({
  poId: z.string().min(1),
  receivedQuantity: optionalNonNegativeInteger("received quantity").transform((v) => v ?? 0),
  actualDeliveryDate: requiredDate("delivery date"),
  delayReported: z.preprocess(
    (value) => value === "on" || value === "true" || value === true,
    z.boolean(),
  ),
  revisedDeliveryDate: optionalDate,
  notes: optionalText(500),
});

export const inspectionSchema = z
  .object({
    poId: z.string().min(1),
    deliveryId: z.string().trim().max(80).default(""),
    inspectedQuantity: quantityField,
    acceptedQuantity: optionalNonNegativeInteger("accepted quantity").transform((v) => v ?? 0),
    defectiveQuantity: optionalNonNegativeInteger("defective quantity").transform((v) => v ?? 0),
    defectNotes: optionalText(500),
    inspectorName: optionalText(80),
    inspectedAt: requiredDate("inspection date"),
  })
  .refine(
    (data) => data.acceptedQuantity + data.defectiveQuantity <= data.inspectedQuantity,
    {
      message: "Accepted plus defective units cannot exceed inspected quantity",
      path: ["defectiveQuantity"],
    },
  );

export const invoiceSchema = z.object({
  poId: z.string().min(1),
  invoiceNumber: z
    .string()
    .trim()
    .min(1, "Enter the invoice number")
    .max(60)
    .transform((v) => v.toUpperCase()),
  invoiceDate: requiredDate("invoice date"),
  invoicedQuantity: quantityField,
  invoicedUnitPrice: requiredMoney("invoiced unit price"),
  invoicedTax: nonNegativeMoney("tax amount"),
  invoicedExtras: nonNegativeMoney("additional charges"),
  notes: optionalText(500),
});

export const reconcileResolveSchema = z.object({
  reviewedAt: z.string().min(1),
  reviewedInvoiceTotal: z.string().regex(/^\d+$/),
  poId: z.string().min(1),
  resolutionNote: z.string().trim().min(3, "Enter a resolution note").max(500),
});

export const webhookConfigSchema = z.object({
  whatsappPhoneId: optionalText(80),
  inboundEmail: emailField.default(""),
  rotateToken: z.preprocess(
    (value) => value === "on" || value === "true" || value === true,
    z.boolean(),
  ),
});

export const sendChannelMessageSchema = z.object({
  entityType: z.enum(["outreach", "negotiation_round"]),
  entityId: z.string().min(1),
  channel: z.enum(["whatsapp", "email"]),
});

export const inboundConfirmQuoteSchema = quoteSchema.extend({
  inboundId: z.string().min(1),
});

export const notificationReadSchema = z.object({
  id: z.string().min(1),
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

export const inviteMemberSchema = z.object({
  email: z.email("Enter a valid work email").max(254).transform((v) => v.trim().toLowerCase()),
  role: z.enum(["owner", "buyer", "viewer"]),
});

export const acceptInviteSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid invitation link").max(200),
    name: z.string().trim().min(2, "Enter your name").max(80),
    password: z.string().min(10, "Use at least 10 characters").max(200),
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const updateMemberRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["owner", "buyer", "viewer"]),
});

export const toggleMemberStatusSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["disable", "enable"]),
});

export const ssoConfigSchema = z
  .object({
    ssoDomain: z
      .string()
      .trim()
      .toLowerCase()
      .max(120)
      .default("")
      .refine(
        (v) => v === "" || /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v),
        "Enter a valid verified domain (e.g. acme.in)",
      ),
    ssoProvider: z.enum(["", "oidc"]).default(""),
    ssoIssuerUrl: z
      .string()
      .trim()
      .max(300)
      .default("")
      .refine(
        (v) => v === "" || /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(v),
        "OIDC issuer URL must start with https://",
      ),
    ssoEnabled: z.preprocess(
      (value) => value === "on" || value === "true" || value === true,
      z.boolean(),
    ),
  })
  .refine(
    (d) => !d.ssoEnabled || (d.ssoDomain !== "" && d.ssoProvider === "oidc" && d.ssoIssuerUrl !== ""),
    {
      message: "Domain, OIDC provider, and HTTPS issuer URL are required to enable SSO metadata.",
      path: ["ssoIssuerUrl"],
    },
  );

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
