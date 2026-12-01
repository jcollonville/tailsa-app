import { number, unit } from "../lib/format.js";

export interface ChartSeries {
  label: string;
  unit: string;
  decimals: number;
  values: (number | null | undefined)[];
  /**
   * Words for a point without a value (« non mesurée »). When set, a missing value is spelled
   * out in the summary and the table and hatched on the curve, never left as a silent gap.
   */
  missing?: string;
}

export interface ChartData {
  kind: "line" | "bar";
  title: string;
  /** Numeric x positions (index or epoch ms), one per value. */
  x: number[];
  /** Human label for each x position, used by the summary and the table. */
  xLabels: string[];
  xTitle: string;
  series: ChartSeries[];
}

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Table cell for one value: the number with its unit, the series' missing words, or a dash. */
export function cellText(series: ChartSeries, index: number): string {
  const value = series.values[index];
  if (!finite(value) && series.missing !== undefined) return series.missing;
  return unit(value, series.decimals, series.unit);
}

/** Index runs `[first, last]` of missing values. */
function missingRuns(values: (number | null | undefined)[]): [number, number][] {
  const runs: [number, number][] = [];
  values.forEach((value, index) => {
    if (finite(value)) return;
    const last = runs.at(-1);
    if (last !== undefined && last[1] === index - 1) last[1] = index;
    else runs.push([index, index]);
  });
  return runs;
}

/** X extents to hatch for missing values: each run reaches halfway to its measured neighbours. */
export function missingRanges(x: number[], values: (number | null | undefined)[]): [number, number][] {
  const at = (index: number) => x[index] ?? 0;
  return missingRuns(values.slice(0, x.length)).map(([first, last]) => [
    first === 0 ? at(0) : (at(first - 1) + at(first)) / 2,
    last === x.length - 1 ? at(last) : (at(last) + at(last + 1)) / 2,
  ]);
}

const MAX_RUNS = 3;

/** « Non mesurée sur 2 points sur 5 (de 14:31 à 14:32). » */
function missingSentence(series: ChartSeries & { missing: string }, labels: string[]): string {
  const runs = missingRuns(series.values);
  const count = runs.reduce((total, [first, last]) => total + last - first + 1, 0);
  if (count === 0) return "";
  const words = series.missing.charAt(0).toLocaleUpperCase("fr") + series.missing.slice(1);
  const points = count === 1 ? "1 point" : `${String(count)} points`;
  const where = runs
    .slice(0, MAX_RUNS)
    .map(([first, last]) => (first === last ? (labels[first] ?? "") : `de ${labels[first] ?? ""} à ${labels[last] ?? ""}`))
    .join(", ");
  const more = runs.length > MAX_RUNS ? ", etc." : "";
  return ` ${words} sur ${points} sur ${String(series.values.length)} (${where}${more}).`;
}

/** One sentence per series for screen readers: range, mean and latest value, and what is not measured. */
export function summarize(data: ChartData): string {
  return data.series
    .map((series) => {
      const points = series.values
        .map((value, index) => ({ value, label: data.xLabels[index] ?? "" }))
        .filter((point): point is { value: number; label: string } => finite(point.value));
      const first = points[0];
      const last = points.at(-1);
      if (first === undefined || last === undefined) {
        return series.missing === undefined
          ? `${series.label} : aucune donnée sur la période.`
          : `${series.label} : ${series.missing} sur toute la période.`;
      }
      let min = first;
      let max = first;
      let total = 0;
      for (const point of points) {
        if (point.value < min.value) min = point;
        if (point.value > max.value) max = point;
        total += point.value;
      }
      const show = (value: number) => unit(value, series.decimals, series.unit);
      const mean = total / points.length;
      const count = points.length === 1 ? "1 valeur" : `${points.length} valeurs`;
      return (
        `${series.label} : de ${show(min.value)} (${min.label}) à ${show(max.value)} (${max.label}), ` +
        `moyenne ${show(mean)} sur ${count}. Dernière valeur : ${show(last.value)} (${last.label}).` +
        (series.missing === undefined ? "" : missingSentence({ ...series, missing: series.missing }, data.xLabels))
      );
    })
    .join(" ");
}

const round = (value: number) => Number(value.toPrecision(12));

/** Round axis ticks covering [min, max] with about `count` steps. */
export function niceTicks(min: number, max: number, count: number): number[] {
  let low = min;
  let high = max;
  if (!finite(low) || !finite(high)) return [];
  if (low === high) {
    low -= 1;
    high += 1;
  }
  const raw = (high - low) / Math.max(1, count);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((nice) => nice * magnitude >= raw - 1e-12) ?? 10) * magnitude;
  const start = Math.floor(round(low / step)) * step;
  const end = Math.ceil(round(high / step)) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= end + step / 2; tick += step) ticks.push(round(tick));
  return ticks;
}

/** SVG path through the defined points; a missing value starts a new segment. */
export function linePath(
  x: number[],
  values: (number | null | undefined)[],
  sx: (x: number) => number,
  sy: (y: number) => number,
): string {
  let path = "";
  let pen = false;
  values.forEach((value, index) => {
    const at = x[index];
    if (!finite(value) || at === undefined) {
      pen = false;
      return;
    }
    path += `${pen ? "L" : "M"}${round(sx(at))} ${round(sy(value))}`;
    pen = true;
  });
  return path;
}

export function tickLabel(value: number, step: number): string {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  return number(value, decimals);
}
