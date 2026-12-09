export interface Result {
  outcome: string;
  played_at: string;
}
export function calculateStats(rows: Result[]) {
  const ordered = [...rows].sort((a, b) => a.played_at.localeCompare(b.played_at));
  const settled = ordered.filter((r) => r.outcome === "win" || r.outcome === "loss");
  const wins = settled.filter((r) => r.outcome === "win").length;
  const losses = settled.length - wins;
  let best = 0,
    run = 0,
    failures = 0;
  const intervals: number[] = [];
  const evolution = settled.map((row, i) => {
    if (row.outcome === "win") {
      run++;
      intervals.push(failures);
      failures = 0;
    } else {
      run = 0;
      failures++;
    }
    best = Math.max(best, run);
    return {
      index: i + 1,
      rate: Math.round(
        (settled.slice(0, i + 1).filter((r) => r.outcome === "win").length / (i + 1)) * 100,
      ),
      date: row.played_at,
    };
  });
  const last = settled.at(-1)?.outcome;
  let current = 0;
  for (let i = settled.length - 1; i >= 0; i--) {
    if (settled[i]?.outcome !== last) break;
    current++;
  }
  const n = settled.length,
    p = n ? wins / n : 0,
    z = 1.96,
    den = 1 + (z * z) / (n || 1),
    center = (p + (z * z) / (2 * (n || 1))) / den,
    margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * (n || 1))) / (n || 1))) / den;
  return {
    wins,
    losses,
    pending: rows.length - n,
    total: rows.length,
    rate: n ? Math.round(p * 100) : 0,
    best,
    current,
    currentOutcome: last,
    failuresPerWin: wins ? losses / wins : null,
    averageGap: intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null,
    evolution,
    settled,
    confidence: n
      ? [
          Math.max(0, Math.round((center - margin) * 100)),
          Math.min(100, Math.round((center + margin) * 100)),
        ]
      : null,
  };
}
