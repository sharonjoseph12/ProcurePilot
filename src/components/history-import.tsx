"use client";

import { useState, useTransition } from "react";
import { importHistory } from "@/app/actions/history";
import { parseSheet, type PriceRow } from "@/lib/imports";
import { formatINR } from "@/lib/format";
import { parseRupeesToPaise } from "@/lib/money";

export function HistoryImport() {
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, start] = useTransition();
  function load(file?: File) {
    setRows([]);
    setNotice("");
    if (!file) return;
    if (file.size > 2000000 || !/\.(xlsx|csv)$/i.test(file.name)) return setNotice("Choose a CSV or XLSX file up to 2 MB.");
    start(async () => {
      try {
        const sheet = file.name.toLowerCase().endsWith(".xlsx")
          ? await (await import("read-excel-file/universal-single-thread")).readSheet(file, {parseNumber: v => v})
          : (await import("csv-parse/browser/esm/sync")).parse(await file.text(), { bom: true, skip_empty_lines: true });
        setRows(parseSheet(sheet));
      } catch (e) {
        setNotice(e instanceof Error && /^(Check |Use the five|Choose 1)/.test(e.message)
          ? e.message : "Unable to read this file. Check the first sheet or export as CSV.");
      }
    });
  }
  function confirm() {
    start(async () => {
      try {
        const result = await importHistory(rows);
        if (result.added === undefined) return setNotice(result.error);
        setNotice(`${result.added} prices imported · ${rows.length - result.added} duplicates skipped`);
        setRows([]);
      } catch { setNotice("Import failed. Retry with the reviewed file."); }
    });
  }
  return <div className="stack">
    <div className="spread">
      <h2>Import purchase prices</h2>
      <a className="btn btn-ghost btn-sm" download="purchase-history.csv" href="/purchase-history.csv">CSV template ↓</a>
    </div>
    <p className="meta">Upload CSV or the first sheet of an XLSX file. Use Date (YYYY-MM-DD), Product, Supplier, Unit and Price (landed INR per unit). Up to 500 rows and 2 MB.</p>
    <input className="input" type="file" accept=".csv,.xlsx" aria-label="Price history file" disabled={busy}
      onChange={e => { load(e.target.files?.[0]); e.target.value = ""; }} />
    <span className="meta" role="status">{busy ? "Processing…" : notice}</span>
    {!!rows.length && <>
      <div className="table-wrap import-preview">
        <table className="table"><thead><tr><th>Date</th><th>Product</th><th>Supplier</th><th>Unit</th><th>Price</th></tr></thead>
          <tbody>{rows.map((r,i) => <tr key={i}><td>{r.date}</td><td>{r.product}</td><td>{r.supplier}</td><td>{r.unit}</td>
            <td>{formatINR(parseRupeesToPaise(r.price)!)}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="meta">Check all rows. These prices inform benchmarks for matching products and units. They create no orders or savings.</p>
      <div className="row">
        <button className="btn" disabled={busy} onClick={confirm}>Import {rows.length} prices</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => setRows([])}>Cancel</button>
      </div>
    </>}
  </div>;
}
