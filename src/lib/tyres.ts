import type { Summary } from "../api/client.js";

export type Tyres = NonNullable<NonNullable<Summary["live"]["tyres_bar"]>>;
export type Wheel = "front_left" | "front_right" | "rear_left" | "rear_right";
/** `low`: under the threshold; `uneven`: well below the other wheels; `unknown`: no reading. */
export type TyreStatus = "ok" | "low" | "uneven" | "unknown";

export const WHEELS: readonly Wheel[] = ["front_left", "front_right", "rear_left", "rear_right"];
/** Pressure (bar) under which a tyre needs a check. */
export const LOW_BAR = 2.6;
/** Largest gap (bar) between a wheel and the highest one before the tyre needs a check. */
export const MAX_SPREAD_BAR = 0.3;
/** Readings older than this are shown as stale: the car only reports its pressures when awake. */
const STALE_MS = 24 * 3_600_000;

export interface WheelReading {
  wheel: Wheel;
  bar: number | null;
  status: TyreStatus;
  /** Distance below the highest known wheel, in bar. */
  gap: number | null;
}

function known(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Hundredths of a bar, so that 3.1 − 2.8 is exactly 0.30 and not 0.30000000000000027. */
const centi = (bar: number): number => Math.round(bar * 100);

export function wheelReadings(tyres: Partial<Tyres> | null | undefined): WheelReading[] {
  const bars = WHEELS.map((wheel) => known(tyres?.[wheel]));
  const present = bars.filter((bar): bar is number => bar !== null);
  const highest = present.length > 0 ? Math.max(...present) : null;
  return WHEELS.map((wheel, index) => {
    const bar = bars[index] ?? null;
    if (bar === null || highest === null) return { wheel, bar: null, status: "unknown", gap: null };
    const status: TyreStatus = centi(bar) < centi(LOW_BAR) ? "low" : centi(highest) - centi(bar) > centi(MAX_SPREAD_BAR) ? "uneven" : "ok";
    return { wheel, bar, status, gap: highest - bar };
  });
}

export function hasReadings(tyres: Partial<Tyres> | null | undefined): boolean {
  return WHEELS.some((wheel) => known(tyres?.[wheel]) !== null);
}

/** The card on the overview: the lowest pressure and whether every known wheel is in range. */
export function tyreSummary(tyres: Partial<Tyres> | null | undefined): { lowest: number | null; ok: boolean; known: number } {
  const readings = wheelReadings(tyres).filter((reading) => reading.bar !== null);
  if (readings.length === 0) return { lowest: null, ok: false, known: 0 };
  return {
    lowest: Math.min(...readings.map((reading) => reading.bar ?? Infinity)),
    ok: readings.every((reading) => reading.status === "ok"),
    known: readings.length,
  };
}

/** The server keeps one timestamp per car, not per wheel: this is the age of the car's last data. */
export function readingAge(updatedAt: string | null | undefined, now: number): "fresh" | "stale" | "unknown" {
  const at = updatedAt === null || updatedAt === undefined ? Number.NaN : Date.parse(updatedAt);
  if (Number.isNaN(at)) return "unknown";
  return now - at > STALE_MS ? "stale" : "fresh";
}
