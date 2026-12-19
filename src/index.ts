import { createClient, type CatalogClient } from './client.ts';
import { loadCatalogJson } from './catalog-loader.js';

export type { CatalogClient } from './client.ts';
export type * from './types.ts';

/** Use the catalog snapshot included in the installed package. */
export function createCatalogClient(): CatalogClient {
  return createClient(loadCatalogJson);
}
