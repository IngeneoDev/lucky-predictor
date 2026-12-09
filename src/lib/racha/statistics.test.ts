import { describe, it, expect } from "vitest";
import { calculateStats } from "./statistics";
const rows = (outcomes: string[]) =>
  outcomes.map((outcome, i) => ({
    outcome,
    played_at: `2026-12-${String(i + 1).padStart(2, "0")}`,
  }));
describe("Estadísticas de resultados", () => {
  it("cuenta aciertos y fallos sin incluir pendientes en la precisión", () => {
    const s = calculateStats(rows(["win", "loss", "win", "pending"]));
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(1);
    expect(s.pending).toBe(1);
    expect(s.rate).toBe(67);
  });
  it("calcula cuántos fallos hay por acierto", () => {
    expect(calculateStats(rows(["loss", "loss", "win", "loss", "win"])).failuresPerWin).toBe(1.5);
  });
  it("calcula los fallos anteriores a cada acierto en orden de fecha", () => {
    expect(calculateStats(rows(["loss", "loss", "win", "loss", "win", "loss"])).averageGap).toBe(
      1.5,
    );
  });
  it("calcula la racha actual y la mejor racha", () => {
    const s = calculateStats(rows(["win", "win", "loss", "loss", "pending"]));
    expect(s.best).toBe(2);
    expect(s.current).toBe(2);
    expect(s.currentOutcome).toBe("loss");
  });
  it("no inventa un intervalo si no hay aciertos", () => {
    expect(calculateStats(rows(["loss"])).averageGap).toBeNull();
    expect(calculateStats([]).confidence).toBeNull();
  });
});
