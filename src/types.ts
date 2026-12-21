export type Dim = 'length' | 'width' | 'height' | 'mass' | 'technicalMaxMass' | 'legalMaxMass';

/** Dimensions in millimetres, masses (kerb and maximum allowed) in kilograms. */
export interface DimStats {
  median: number;
  min: number;
  max: number;
  n: number;
}
export interface YearEntry {
  year: number;
  vehicles: number;
  /** True when length, width, height, and kerb mass all have plausible measurements. */
  complete: boolean;
  /** A dimension is absent when the group has no plausible measurement for it. */
  dimensions: Partial<Record<Dim, DimStats>>;
}
export interface ModelEntry {
  name: string;
  family?: string;
  years: YearEntry[];
}
export interface FamilyEntry {
  name: string;
  models: string[];
  years: YearEntry[];
}
export interface MakeEntry {
  name: string;
  models: ModelEntry[];
  families?: FamilyEntry[];
}

export interface CatalogSource {
  url: string;
  lastModified: string;
  size: number;
}
export interface MakeSummary {
  name: string;
  file: string;
  models: number;
  vehicles: number;
}
/** `index.json`: small file listing all makes plus provenance. */
export interface CatalogIndex {
  generatedAt: string;
  source: CatalogSource;
  makes: MakeSummary[];
}
/** Full single-file `catalog.json`. */
export interface Catalog {
  generatedAt: string;
  source: CatalogSource;
  makes: MakeEntry[];
}
