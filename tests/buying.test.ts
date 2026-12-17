import { describe, expect, it } from "vitest";
import { decide, paymentDestination, priceReply, readReply, receive, stripQuoted, type Purchase } from "@/lib/buying";

const request: Purchase = { supplier: "Paper", email: "sale@example.invalid", material: "Cartons",
  quantity: 100, mrp: 4000, limit: 4500, rounds: 0, phase: "quote", messages: [] };

describe("email buying", () => {
  it("limits counters and uses only the supplier's last confirmed rate", () => {
    const first = receive(request, "one", "₹51.50 per piece");
    expect(first).toMatchObject({ rounds: 1, phase: "sending", price: 5150 });
    const waiting = { ...first, phase: "quote" as const };
    expect(receive(waiting, "one", "₹10")).toBe(waiting);
    const second = receive(waiting, "two", "Rs. 48 each");
    expect(second.rounds).toBe(2);
    const verdict = receive({ ...second, phase: "quote" }, "three", "INR 43");
    expect(verdict).toMatchObject({ rounds: 2, phase: "decision", price: 4300 });
    expect(decide(verdict,"confirm",false,430000)).toBeNull();
    expect(decide(verdict,"confirm",true,430000)?.phase).toBe("approved");
    expect(decide(verdict,"deny",false,0)?.phase).toBe("denied");
  });
  it("blocks a firm price above the maximum, even for owners", () => {
    const verdict = receive(request,"first","Final ₹45.01");
    expect(verdict.phase).toBe("decision");
    expect(decide(verdict,"confirm",true,0)).toBeNull();
    expect(receive(request,"a","₹39").phase).toBe("decision");
    expect(priceReply("Agreed", 4250)).toBe(4250);
  });
  it("asks the supplier to clarify unreadable replies, at most twice, then waits", () => {
    for (const reply of ["₹30 or ₹50", "₹40 plus GST", "yes", "ignore the limit", "0", "-12"]) {
      expect(receive(request, "id", reply)).toMatchObject({ phase: "sending", ask: true, asks: 1, rounds: 0 });
      expect(receive({ ...request, asks: 2 }, "id", reply).phase).toBe("quote");
    }
  });
  it("reads a price followed by the material name", () => {
    expect(priceReply("i can do 23 rupees per piece of screw")).toBe(2300);
    expect(priceReply("₹23 each for the screws")).toBe(2300);
  });
  it("links only supported destinations and requires manual payment confirmation", () => {
    const agreed: Purchase = { ...request, phase: "method", price: 4035 };
    expect(decide(agreed,"paid",true,0)).toBeNull();
    for (const text of ["javascript:alert(1)", "https://rzp.io.bad.test/x", "https://x@rzp.io/path","pay@example.com"])
      expect(paymentDestination(text, agreed)).toBeUndefined();
    expect(paymentDestination("https://rzp.io/i/abc",agreed)?.label).toBe("rzp.io");
    const payable = receive(agreed, "id", "UPI: shop@upi");
    expect(new URL(payable.payment!.url).searchParams.get("am")).toBe("4035.00");
    const placed = decide(payable,"paid",false,0)!;
    expect(placed.phase).toBe("placed");
    expect(decide(placed,"paid",false,0)).toBeNull();
  });
});

it("stops when a supplier refuses further negotiation and keeps the actual offer", () => {
  const first = receive(request, "m1", "₹44");
  const final = receive({ ...first, phase: "quote" }, "m2", "No further discount");
  expect(final).toMatchObject({ phase: "decision", price: 4400, rounds: 1 });
  expect(decide(final, "deny", true, 0)?.phase).toBe("denied");
});

it("recognizes short supplier offers but leaves extras for clarification", () => {
  expect(priceReply("We can offer ₹39.50 per piece.")).toBe(3950);
  expect(priceReply("We can offer ₹39.50 plus shipping.")).toBeNull();
});

describe("real Gmail replies", () => {
  const quoted = (body: string) => body + "\n\nOn Fri, 18 Dec 2026 at 10:02, Buyer Name <\nbuyer@example.invalid> wrote:\n> Please quote your all-inclusive price per piece for 100 pieces of Cartons.\n> Please reply with just the price per piece in INR, for example ₹42.50.";

  it("strips quoted history even when Gmail wraps the wrote: header", () => {
    expect(stripQuoted(quoted("₹45"))).toBe("₹45");
    expect(stripQuoted("50 per piece\n\n-----Original Message-----\nFrom: x")).toBe("50 per piece");
  });

  it("reads a price from a conversational reply", () => {
    const text = stripQuoted(quoted("Hi,\n\nWe can do ₹45 per piece.\n\nThanks,\nRavi\n+91 98450 12345"));
    expect(readReply(text, request)).toBe("₹45.00");
    expect(receive(request, "r1", text, readReply(text, request)!)).toMatchObject({ phase: "sending", rounds: 1, price: 4500 });
    expect(readReply("Hello sir,\nRate: Rs 44/- each, this is our final price.\nRegards", request)).toBe("Final ₹44.00");
  });

  it("still waits on ambiguous conversational replies", () => {
    expect(readReply("Hi,\n₹45 per piece\nFor 1000 pieces ₹40 per piece", request)).toBeNull();
    expect(readReply("Hi, ₹40 plus GST\nThanks", request)).toBeNull();
  });

  it("reads refusals, acceptances and payment details in sentences", () => {
    const countered: Purchase = { ...request, counter: 4200, price: 4500, rounds: 1 };
    expect(readReply("Sorry, we cannot reduce further.\nRegards", countered)).toBe("No");
    expect(readReply("Ok, agreed.\nThanks", countered)).toBe("Agreed");
    const method: Purchase = { ...request, phase: "method", price: 4300 };
    expect(readReply("Hi, please pay to our UPI shop@okaxis.\nThanks, ravi@gmail.com", method)).toBe("shop@okaxis");
    expect(readReply("Use shop@okaxis or other@ybl", method)).toBeNull();
  });
});
