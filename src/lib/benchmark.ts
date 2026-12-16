export type Confidence = "insufficient" | "medium" | "high";

export type Benchmark = {
  count: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  confidence: Confidence;
  firstDate: string | null;
  lastDate: string | null;
};

export type BenchmarkPosition = "below" | "within" | "above";

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 1) return sorted[0] as number;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  const value =
    (sorted[lower] as number) * (1 - weight) + (sorted[upper] as number) * weight;
  return Math.round(value);
}

/**
 * Benchmark from the organization's own landed unit costs.
 * Fewer than three observations is always "insufficient" (PRD §6.4).
 */
export function computeBenchmark(
  observations: Array<{ unitPaise: number; date?: string }>,
): Benchmark | null {
  if (observations.length === 0) return null;
  const values = observations
    .map((item) => item.unitPaise)
    .filter((value) => Number.isSafeInteger(value) && value > 0)
    .sort((a, b) => a - b);
  if (values.length === 0) return null;

  const dates = observations
    .map((item) => item.date)
    .filter((date): date is string => Boolean(date))
    .sort();

  return {
    count: values.length,
    min: values[0] as number,
    p25: quantile(values, 0.25),
    median: quantile(values, 0.5),
    p75: quantile(values, 0.75),
    max: values[values.length - 1] as number,
    confidence:
      values.length < 3 ? "insufficient" : values.length < 8 ? "medium" : "high",
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
  };
}

/** Uses the interquartile range as the typical range. */
export function classifyQuote(unitPaise: number, benchmark: Benchmark): BenchmarkPosition {
  if (unitPaise < benchmark.p25) return "below";
  if (unitPaise > benchmark.p75) return "above";
  return "within";
}

const dayIST = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function dailyPrices(rows: { date: string; unitPaise: number }[]) {
  const days = new Map<string, number[]>();
  for (const row of rows) {
    const date = row.date.length === 10 ? row.date : dayIST.format(new Date(row.date));
    const values = days.get(date) ?? [];
    values.push(row.unitPaise);
    days.set(date, values);
  }
  return Array.from(days, ([date, values]) => {
    values.sort((a,b) => a-b);
    return { date, median: quantile(values, 0.5), count: values.length };
  }).sort((a,b) => a.date.localeCompare(b.date));
}
