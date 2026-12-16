/** Plausible ranges for passenger cars (M1/M1G). Values outside are treated as missing. */
export const LIMITS = {
  length: [2000, 7000],
  width: [1200, 2600],
  height: [900, 2600],
  mass: [400, 4000],
  technicalMaxMass: [800, 6000],
  legalMaxMass: [800, 6000],
} as const;

export type Dim = keyof typeof LIMITS;

export function clean(dim: Dim, raw: string): number | undefined {
  const v = Number.parseInt(raw, 10);
  if (!Number.isFinite(v)) return undefined;
  const [lo, hi] = LIMITS[dim];
  return v >= lo && v <= hi ? v : undefined;
}
