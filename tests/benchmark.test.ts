import { describe, expect, it } from "vitest";
import { classifyQuote, computeBenchmark } from "@/lib/benchmark";

describe("computeBenchmark", () => {
  it("returns null without observations", () => {
    expect(computeBenchmark([])).toBeNull();
  });

  it("labels a single observation as insufficient", () => {
    const benchmark = computeBenchmark([
      { unitPaise: 100, date: "2026-01-01T00:00:00.000Z" },
    ]);
    expect(benchmark).not.toBeNull();
    expect(benchmark?.count).toBe(1);
    expect(benchmark?.confidence).toBe("insufficient");
    expect(benchmark?.median).toBe(100);
    expect(benchmark?.firstDate).toBe("2026-01-01T00:00:00.000Z");
  });

  it("computes quartiles for five observations", () => {
    const benchmark = computeBenchmark([
      { unitPaise: 140 },
      { unitPaise: 100 },
      { unitPaise: 130 },
      { unitPaise: 110 },
      { unitPaise: 120 },
    ]);
    expect(benchmark?.min).toBe(100);
    expect(benchmark?.p25).toBe(110);
    expect(benchmark?.median).toBe(120);
    expect(benchmark?.p75).toBe(130);
    expect(benchmark?.max).toBe(140);
    expect(benchmark?.confidence).toBe("medium");
  });

  it("reaches high confidence at eight observations", () => {
    const values = [100, 110, 120, 130, 140, 150, 160, 170].map((unitPaise) => ({
      unitPaise,
    }));
    expect(computeBenchmark(values)?.confidence).toBe("high");
  });
});

describe("classifyQuote", () => {
  const benchmark = computeBenchmark([100, 110, 120, 130, 140].map((unitPaise) => ({ unitPaise })))!;

  it("classifies against the interquartile range", () => {
    expect(classifyQuote(90, benchmark)).toBe("below");
    expect(classifyQuote(120, benchmark)).toBe("within");
    expect(classifyQuote(150, benchmark)).toBe("above");
  });
});
