import { randomUUID } from "node:crypto";
import { writeAudit } from "./audit";
import type { Db } from "./db";
import {
  deliveries, inboundMessages, inspections, invoices, negotiationRounds, negotiations,
  outreach, outreachFollowUps, purchaseOrders, quotes, requirements, suppliers,
} from "./db/schema";
import { todayIST } from "./format";
import { computeLandedCost, normalizeProductKey } from "./money";
import { recordNotification } from "./notifications";
import { parseQuote } from "./quote-parser";
import { formatPoNumber } from "./purchase";
import { syncReconciliation } from "./sync-reconciliation";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const vendors = [
  ["Loomfield Textiles", "Coimbatore", "Cotton canvas, cotton twill"],
  ["Riverbend Mills", "Tiruppur", "Cotton canvas, cotton twill"],
  ["Westgate Weaves", "Surat", "Cotton canvas, fabric"],
  ["Foldline Packaging", "Pune", "Cartons, mailers"],
  ["Thread & Form", "Bengaluru", "Woven labels, cotton tape"],
] as const;

const purchases = [
  { product: "Cotton canvas", specs: "Natural, 12 oz, 60 inch", quantity: 800, unit: "m", price: 17600, vendor: 0, stage: "closed", due: -24 },
  { product: "Shipping cartons", specs: "5 ply, 40 × 30 × 25 cm", quantity: 500, unit: "pcs", price: 4200, vendor: 3, stage: "partial", due: -2 },
  { product: "Woven labels", specs: "Black on ivory, folded edge", quantity: 3000, unit: "pcs", price: 380, vendor: 4, stage: "sent", due: 4 },
  { product: "Cotton twill", specs: "Navy, 220 GSM", quantity: 600, unit: "m", price: 13800, vendor: 1, stage: "approval", due: 9 },
  { product: "Cotton canvas", specs: "Natural, 12 oz, 60 inch", quantity: 1200, unit: "m", price: 18500, vendor: 0, stage: "active", due: 12 },
  { product: "Cotton tape", specs: "Unbleached, 25 mm", quantity: 900, unit: "m", price: 950, vendor: 4, stage: "sourcing", due: 15 },
] as const;

export function populateDemo(tx: Tx, orgId: string, userId: string) {
  const now = Date.now();
  const at = (days: number) => new Date(now + days * 86400000).toISOString();
  const today = Date.parse(todayIST());
  const date = (days: number) => new Date(today + days * 86400000).toISOString().slice(0, 10);
  const owner = { orgId, createdBy: userId };
  const ids = vendors.map(([name, city, categories]) => {
    const id = randomUUID();
    tx.insert(suppliers).values({
      id, orgId, name, city, categories, createdAt: at(-45), updatedAt: at(-45),
      notes: "Fictional supplier for this demo workspace.",
    }).run();
    return id;
  });

  for (const [index, item] of purchases.entries()) {
    const { product, specs, quantity, unit, price, vendor, stage, due } = item;
    const requirementId = randomUUID();
    const supplierId = ids[vendor]!;
    const ordered = stage === "closed" || stage === "partial" || stage === "sent";
    const start = Math.min(-4, due - 11);
    const productKey = normalizeProductKey(product);
    const deliveryLocation = "Bengaluru";
    const title = `${product} · ${specs.split(",")[0]}`;
    const targetUnitPaise = price;
    const maxUnitPaise = price * 2;
    tx.insert(requirements).values({
      ...owner, id: requirementId, title, productName: product, productKey, specs, quantity, unit,
      targetUnitPaise, maxUnitPaise, deliveryLocation, deliveryBy: date(due),
      rawText: `Need ${quantity} ${unit} of ${product.toLowerCase()} (${specs}) in Bengaluru by ${date(due)}.`,
      status: stage === "closed" ? "closed" : ordered ? "approved" : stage === "sourcing" ? "sourcing" : "negotiating",
      createdAt: at(start), updatedAt: at(start + 3),
    }).run();

    const terms = (unitPricePaise: number, freight: number) => {
      const costs = {
        unitPricePaise, gstRateBp: 500, gstIncluded: false, transportPaise: freight,
        packagingPaise: 0, otherPaise: 0,
      };
      const { gstPaise, landedTotalPaise, landedUnitPaise } = computeLandedCost({ ...costs, quantity });
      return { ...costs, gstPaise, landedTotalPaise, landedUnitPaise };
    };
    const quoteId = randomUUID();
    const candidates = stage === "active" ? [0, 1, 2] : [vendor];
    for (const candidate of candidates) {
      const outreachId = randomUUID();
      const waiting = stage === "sourcing";
      tx.insert(outreach).values({
        orgId, id: outreachId, supplierId: ids[candidate]!, requirementId, channel: "phone",
        message: `Please quote ${quantity} ${unit} of ${product.toLowerCase()}, ${specs}. Include freight to Bengaluru and payment terms.`,
        status: waiting ? "sent" : "responded", createdAt: at(start), sentAt: at(start),
        respondedAt: waiting ? null : at(start + 1),
      }).run();
      if (waiting) {
        tx.insert(outreachFollowUps).values({
          orgId, id: randomUUID(), outreachId, recordedBy: userId, channel: "phone",
          notes: "Requested stock confirmation and a written quote.", createdAt: at(-1),
        }).run();
        continue;
      }
      const premium = candidate === vendor ? 0 : candidate * 400;
      tx.insert(quotes).values({
        ...owner, ...terms(price + premium, 45000 + premium * 30),
        id: candidate === vendor ? quoteId : randomUUID(), supplierId: ids[candidate]!,
        requirementId, deliveryDays: 8 - candidate, paymentTerms: "Net 15", moq: 100,
        specsNote: specs, createdAt: at(start + 1),
      }).run();
    }
    if (stage === "sourcing") continue;

    const negotiationId = randomUUID();
    const final = terms(price - Math.min(300, Math.floor(price / 20)), 25000);
    const approvedAt = ordered ? at(start + 3) : null;
    tx.insert(negotiations).values({
      ...owner, id: negotiationId, requirementId, quoteId, supplierId,
      status: ordered ? "agreed" : stage === "approval" ? "pending_approval" : "active",
      targetUnitPaise, maxUnitPaise, openingUnitPaise: final.unitPricePaise - 10,
      currentUnitPricePaise: final.unitPricePaise, currentGstRateBp: final.gstRateBp,
      currentGstIncluded: false, currentGstPaise: final.gstPaise, currentTransportPaise: final.transportPaise,
      currentLandedTotalPaise: final.landedTotalPaise, currentLandedUnitPaise: final.landedUnitPaise,
      currentDeliveryDays: 8, currentPaymentTerms: "Net 30", currentCreditDays: 30, currentMoq: 100,
      roundCount: 2, approvedBy: ordered ? userId : null, approvedAt,
      submittedBy: stage === "active" ? null : userId, submittedAt: stage === "active" ? null : at(start + 3),
      createdAt: at(start + 1), updatedAt: at(start + 3),
    }).run();
    for (const buyer of [true, false]) {
      tx.insert(negotiationRounds).values({
        ...owner, ...(buyer ? terms(final.unitPricePaise - 10, 0) : final),
        id: randomUUID(), negotiationId, roundNumber: buyer ? 1 : 2,
        actor: buyer ? "buyer" : "supplier", kind: buyer ? "counteroffer" : "supplier_offer",
        paymentTerms: "Net 30", creditDays: 30, deliveryDays: 8, moq: 100,
        message: buyer ? "Can you include freight and extend credit to 30 days?"
          : "We can offer 30 days and reduce freight to ₹250. Dispatch within eight days.",
        createdAt: at(start + (buyer ? 2 : 3)),
      }).run();
    }
    if (stage === "approval") {
      recordNotification(tx, {
        orgId, recipientRole: "owner", kind: "approval_needed", title: "Review cotton twill terms",
        body: "Riverbend Mills offered 30 days of credit.", linkUrl: `/app/negotiations/${negotiationId}`,
        entityType: "negotiation", entityId: negotiationId,
      });
    }
    if (!ordered) continue;

    const poId = randomUUID();
    const poNumber = formatPoNumber(Number(date(start + 3).slice(0, 4)), index + 1);
    const complete = stage === "closed";
    const po = tx.insert(purchaseOrders).values({
      ...owner, id: poId, negotiationId, requirementId, supplierId, poNumber,
      productName: product, productKey, specs, quantity, unit, deliveryLocation,
      status: complete ? "completed" : stage === "partial" ? "partially_delivered" : "sent",
      unitPricePaise: final.unitPricePaise, gstRateBp: final.gstRateBp, gstPaise: final.gstPaise,
      transportPaise: final.transportPaise, totalPaise: final.landedTotalPaise,
      landedUnitPaise: final.landedUnitPaise, paymentTerms: "Net 30", promisedDeliveryDate: date(due),
      approvedAt, approvedBy: userId, issuedAt: approvedAt, completedAt: complete ? at(due) : null,
      createdAt: at(start + 3), updatedAt: at(Math.min(due, -1)),
    }).returning().get();
    if (stage !== "sent") {
      const received = complete ? quantity : 450;
      const deliveryId = randomUUID();
      tx.insert(deliveries).values({
        orgId, id: deliveryId, poId, recordedBy: userId, expectedQuantity: quantity, receivedQuantity: received,
        actualDeliveryDate: date(due), status: complete ? "received" : "partial",
        delayReported: !complete, revisedDeliveryDate: complete ? null : date(2), createdAt: at(due),
      }).run();
      tx.insert(inspections).values({
        ...owner, id: randomUUID(), poId, deliveryId, inspectedQuantity: received,
        acceptedQuantity: received, status: "passed", inspectedAt: date(due), createdAt: at(due),
      }).run();
      tx.insert(invoices).values({
        ...owner, id: randomUUID(), poId, supplierId, invoiceNumber: `DEMO-${index + 1}`,
        invoiceDate: date(due), invoicedQuantity: quantity, invoicedUnitPaise: final.unitPricePaise,
        invoicedTaxPaise: final.gstPaise, invoicedExtrasPaise: final.transportPaise,
        invoicedTotalPaise: po.totalPaise, createdAt: at(due),
      }).run();
    }
    syncReconciliation(tx, orgId, po);
  }
  const reply = "Cotton canvas at ₹178 per metre plus 5% GST. Freight ₹450. Delivery in 7 days, payment Net 30.";
  tx.insert(inboundMessages).values({
    id: randomUUID(), orgId, channel: "email", externalMessageId: randomUUID(),
    senderAddress: "sales@westgate.example.invalid", supplierId: ids[2],
    subject: "Sample revised offer · Cotton canvas", body: reply,
    parsedJson: JSON.stringify(parseQuote(reply, 1)), receivedAt: at(0),
  }).run();
  writeAudit(tx, {
    orgId, userId, action: "demo.examples_created", entityType: "organization", entityId: orgId,
    detail: { suppliers: ids.length, requirements: purchases.length },
  });
}
