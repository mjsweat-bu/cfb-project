const DASH = "–";

export const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? DASH : `${Math.round(100 * x)}%`);
export const fixed = (x: number | null | undefined, d: number) => (x == null || !Number.isFinite(x) ? DASH : x.toFixed(d));
export const signed = (x: number | null | undefined, d = 0) =>
  x == null || !Number.isFinite(x) ? DASH : `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`;
export const int = (x: number | null | undefined) => (x == null ? DASH : x.toLocaleString());
