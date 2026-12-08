import { describe, expect, it } from "vitest";
import { LOW_BAR, MAX_SPREAD_BAR, WHEELS, hasReadings, readingAge, tyreSummary, wheelReadings } from "./tyres.js";

const even = { front_left: 2.9, front_right: 2.9, rear_left: 2.95, rear_right: 2.9 };

describe("tyre readings", () => {
  it("always gives the four wheels, front first, left before right", () => {
    expect(WHEELS).toEqual(["front_left", "front_right", "rear_left", "rear_right"]);
    expect(wheelReadings(even).map((r) => [r.wheel, r.bar])).toEqual([
      ["front_left", 2.9],
      ["front_right", 2.9],
      ["rear_left", 2.95],
      ["rear_right", 2.9],
    ]);
    expect(wheelReadings(null)).toHaveLength(4);
    expect(wheelReadings(undefined).every((r) => r.bar === null && r.status === "unknown")).toBe(true);
  });

  it("keeps the thresholds of the overview card", () => {
    expect(LOW_BAR).toBe(2.6);
    expect(MAX_SPREAD_BAR).toBe(0.3);
  });

  it("marks wheels in range as ok", () => {
    expect(wheelReadings(even).map((r) => r.status)).toEqual(["ok", "ok", "ok", "ok"]);
  });

  it("flags a wheel under the low threshold", () => {
    const [fl] = wheelReadings({ ...even, front_left: 2.5 });
    expect(fl?.status).toBe("low");
    expect(wheelReadings({ ...even, front_left: LOW_BAR }).at(0)?.status).not.toBe("low");
  });

  it("flags a wheel far below the others even above the low threshold", () => {
    const readings = wheelReadings({ front_left: 2.65, front_right: 3.1, rear_left: 3.1, rear_right: 3.0 });
    expect(readings.map((r) => r.status)).toEqual(["uneven", "ok", "ok", "ok"]);
    expect(readings[0]?.gap).toBeCloseTo(0.45);
    expect(readings[1]?.gap).toBe(0);
  });

  it("does not flag a spread of exactly the maximum, whatever the float rounding", () => {
    expect(wheelReadings({ front_left: 2.7, front_right: 3.0, rear_left: 3.0, rear_right: 3.0 })[0]?.status).toBe("ok");
    expect(wheelReadings({ front_left: 2.8, front_right: 3.1, rear_left: 3.1, rear_right: 3.1 })[0]?.status).toBe("ok");
  });

  it("leaves missing wheels unknown and judges the others", () => {
    const readings = wheelReadings({ front_left: 2.9, front_right: null, rear_left: 2.2 });
    expect(readings.map((r) => r.status)).toEqual(["ok", "unknown", "low", "unknown"]);
    expect(readings[1]?.bar).toBeNull();
    expect(readings[1]?.gap).toBeNull();
  });

  it("ignores non-finite values", () => {
    expect(wheelReadings({ ...even, rear_left: Number.NaN }).at(2)).toMatchObject({ bar: null, status: "unknown" });
  });
});

describe("tyre summary", () => {
  it("gives the lowest pressure and whether all is fine", () => {
    expect(tyreSummary(even)).toEqual({ lowest: 2.9, ok: true, known: 4 });
    expect(tyreSummary({ ...even, rear_right: 2.5 })).toEqual({ lowest: 2.5, ok: false, known: 4 });
    expect(tyreSummary({ ...even, rear_right: 2.5 }).ok).toBe(false);
  });

  it("is not ok when the spread is too wide", () => {
    expect(tyreSummary({ front_left: 2.7, front_right: 3.1, rear_left: 3.1, rear_right: 3.1 }).ok).toBe(false);
  });

  it("has nothing to say without readings", () => {
    expect(tyreSummary(null)).toEqual({ lowest: null, ok: false, known: 0 });
    expect(tyreSummary({})).toEqual({ lowest: null, ok: false, known: 0 });
  });

  it("detects whether there is any reading", () => {
    expect(hasReadings(even)).toBe(true);
    expect(hasReadings({ rear_left: 2.8 })).toBe(true);
    expect(hasReadings({ front_left: null })).toBe(false);
    expect(hasReadings(null)).toBe(false);
  });
});

describe("age of the readings", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  it("is fresh within a day", () => {
    expect(readingAge("2026-12-08T11:55:00Z", now)).toBe("fresh");
    expect(readingAge("2026-12-07T12:00:01Z", now)).toBe("fresh");
  });
  it("is stale after a day", () => {
    expect(readingAge("2026-12-07T11:59:59Z", now)).toBe("stale");
    expect(readingAge("2026-11-01T00:00:00Z", now)).toBe("stale");
  });
  it("is unknown without a usable date", () => {
    expect(readingAge(null, now)).toBe("unknown");
    expect(readingAge(undefined, now)).toBe("unknown");
    expect(readingAge("n'importe quoi", now)).toBe("unknown");
  });
});
