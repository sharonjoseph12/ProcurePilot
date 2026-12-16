"use client";

import { useState, useTransition } from "react";
import { draftLocalQuestion } from "@/app/actions/negotiations";

export function ModelCheck() {
  const [result, setResult] = useState("");
  const [pending, start] = useTransition();
  function check() {
    start(async () => {
      const before = performance.now();
      const text = await draftLocalQuestion("price").catch(() => null);
      setResult(text ? `Price question · ${Math.round(performance.now() - before)} ms round trip · ${text}`
        : "No usable question returned. Check the local service and retry.");
    });
  }
  return <div className="row">
    <button className="btn btn-sm" disabled={pending} type="button" onClick={check}>Test local drafting</button>
    <span className="meta" role="status">{pending ? "Running on the app server…" : result}</span>
  </div>;
}
