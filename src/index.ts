import { createClient, type CatalogClient, type CatalogClientOptions } from './client.ts';
import { loadCatalogJson } from './catalog-loader.js';

export type { CatalogClient, CatalogClientOptions, SelectionMode } from './client.ts';
export type * from './types.ts';

/** Use the catalog snapshot included in the installed package. */
export function createCatalogClient(options?: CatalogClientOptions): CatalogClient {
  return createClient(loadCatalogJson, options);
}
