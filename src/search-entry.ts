import { createVehicleSearch as createSearch, type VehicleSearchOptions, type VehicleSearchResult } from './search.js';
import selector from './selector-loader.js';

export type { VehicleSearchOptions, VehicleSearchResult } from './search.js';

export function createVehicleSearch(options?: VehicleSearchOptions): (query: string) => VehicleSearchResult[] {
  return createSearch(selector, options);
}
