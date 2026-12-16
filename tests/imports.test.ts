import { dailyPrices } from "../src/lib/benchmark";
import { expect, it } from "vitest";
import { parse } from "csv-parse/sync";
import { chatMessages, parseSheet } from "../src/lib/imports";

it("reads Android and iOS exports with multiline messages and excludes media and notices", () => {
  const rows = chatMessages("12/09/26, 10:02 am - Buyer: Price?\n12/09/26, 10:03 am - Seller: ₹175\nFreight ₹20\n12/09/26, 10:05 am - Seller: <Media omitted>\n[12/09/2026, 10:10:01 AM] Seller: 3 days credit\n12/09/26, 10:15 am - Security code changed");
  expect(rows.map(row => row.body)).toEqual(["3 days credit", "₹175\nFreight ₹20", "Price?"]);
  expect(rows[0]?.sender).toBe("Seller");
  expect(chatMessages("unrecognized file")).toEqual([]);
});

it("accepts reordered CSV and Excel dates, rejects invalid amounts and calendar dates", () => {
  const data = parse('Supplier,Product,Unit,Price,Date\n"ABC, Ltd",Steel,KG,1.09,2025-04-01');
  const headers = data[0]!;
  const row: unknown[] = data[1]!;
  expect(parseSheet([headers, row])[0]).toMatchObject({ supplier: "ABC, Ltd", unit: "kg", price: "1.09" });
  row[4] = new Date("2025-04-01");
  expect(parseSheet([headers, row])[0]?.date).toBe("2025-04-01");
  row[4] = "2025-02-29";
  expect(() => parseSheet([headers, row])).toThrow(/date/);
  row[3] = "1.001";
  row[4] = "2025-02-28";
  expect(() => parseSheet([headers, row])).toThrow(/price/);
});

it("combines Indian calendar days and timestamps and rounds the median to paise", () => {
  expect(dailyPrices([
    { date: "2025-04-01", unitPaise: 1001 },
    { date: "2025-03-31T18:30:00.000Z", unitPaise: 1002 },
    { date: "2025-03-31T18:29:59.999Z", unitPaise: 900 },
  ])).toEqual([
    {date: "2025-03-31", median: 900, count: 1},
    {date: "2025-04-01", median: 1002, count: 2},
  ]);
});
