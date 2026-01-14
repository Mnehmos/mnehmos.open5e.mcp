/**
 * URL building utilities for Open5e API and frontend
 * @module api/urls
 */

import type { ResourceType } from '../schema/index.js';

// =============================================================================
// Base URLs
// =============================================================================

export const OPEN5E_API_BASE = 'https://api.open5e.com';
export const OPEN5E_WEB_BASE = 'https://open5e.com';

// =============================================================================
// API Version Mapping
// =============================================================================

/**
 * Map of resource types to their API versions
 * Open5e is migrating from v1 to v2, so some endpoints are mixed
 */
const API_VERSIONS: Record<ResourceType, 'v1' | 'v2'> = {
  spells: 'v2',
  monsters: 'v1',
  classes: 'v1',
  subclasses: 'v1',
  races: 'v2',
  subraces: 'v1',
  items: 'v1',
  magicitems: 'v1',
  weapons: 'v2',
  armor: 'v2',
  feats: 'v2',
  backgrounds: 'v2',
  conditions: 'v2',
  sections: 'v1',
  planes: 'v1'
};

/**
 * Get the API version for a resource type
 */
export function getApiVersion(resourceType: ResourceType): 'v1' | 'v2' {
  return API_VERSIONS[resourceType] ?? 'v1';
}

// =============================================================================
// API URL Builders
// =============================================================================

/**
 * Build API endpoint URL for a resource type
 */
export function buildApiEndpoint(resourceType: ResourceType): string {
  const version = getApiVersion(resourceType);
  return `${OPEN5E_API_BASE}/${version}/${resourceType}/`;
}

/**
 * Build API URL for a specific resource by slug
 */
export function buildApiUrl(resourceType: ResourceType, slug: string): string {
  const version = getApiVersion(resourceType);
  return `${OPEN5E_API_BASE}/${version}/${resourceType}/${slug}/`;
}

/**
 * Build API URL with query parameters
 */
export function buildApiUrlWithParams(
  resourceType: ResourceType,
  params: Record<string, string | number | boolean | undefined>
): string {
  const endpoint = buildApiEndpoint(resourceType);
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      searchParams.set(key, String(value));
    }
  }

  const queryString = searchParams.toString();
  return queryString ? `${endpoint}?${queryString}` : endpoint;
}

// =============================================================================
// Frontend URL Builders
// =============================================================================

/**
 * URL paths for each resource type on the Open5e website
 */
const WEB_PATHS: Record<ResourceType, string> = {
  spells: '/spells',
  monsters: '/monsters',
  classes: '/classes',
  subclasses: '/classes',        // Subclasses are under class pages
  races: '/races',
  subraces: '/races',            // Subraces are under race pages
  items: '/equipment',
  magicitems: '/magic-items',
  weapons: '/equipment/weapons',
  armor: '/equipment/armor',
  feats: '/feats',
  backgrounds: '/backgrounds',
  conditions: '/conditions',
  sections: '/sections',
  planes: '/sections/planes'
};

/**
 * Build frontend URL for a specific resource
 *
 * @example
 * buildWebUrl('spells', 'fireball')
 * // => 'https://open5e.com/spells/fireball'
 *
 * buildWebUrl('monsters', 'adult-red-dragon')
 * // => 'https://open5e.com/monsters/adult-red-dragon'
 */
export function buildWebUrl(resourceType: ResourceType, slug: string): string {
  const basePath = WEB_PATHS[resourceType];
  return `${OPEN5E_WEB_BASE}${basePath}/${slug}`;
}

/**
 * Build frontend URL for a source document
 *
 * @example
 * buildDocumentUrl('srd-2014')
 * // => 'https://open5e.com/sources/srd-2014'
 */
export function buildDocumentUrl(documentSlug: string): string {
  return `${OPEN5E_WEB_BASE}/sources/${documentSlug}`;
}

/**
 * Build frontend URL for a filtered list
 *
 * @example
 * buildFilteredListUrl('spells', 'class', 'wizard')
 * // => 'https://open5e.com/spells/by-class/wizard'
 */
export function buildFilteredListUrl(
  resourceType: ResourceType,
  filterType: string,
  filterValue: string
): string {
  const basePath = WEB_PATHS[resourceType];
  return `${OPEN5E_WEB_BASE}${basePath}/by-${filterType}/${filterValue}`;
}

/**
 * Build frontend URL for the main list of a resource type
 */
export function buildListUrl(resourceType: ResourceType): string {
  const basePath = WEB_PATHS[resourceType];
  return `${OPEN5E_WEB_BASE}${basePath}`;
}

// =============================================================================
// Response Enrichment
// =============================================================================

/**
 * Extract the slug from a v2 API key
 * v2 keys are in format: {document}_{slug}
 * Example: "srd-2014_fireball" -> "fireball"
 */
export function extractSlugFromKey(key: string): string {
  const underscoreIndex = key.indexOf('_');
  if (underscoreIndex === -1) {
    return key; // Fallback: return as-is if no underscore
  }
  return key.substring(underscoreIndex + 1);
}

/**
 * Get the slug from a resource, handling both v1 (slug) and v2 (key) formats
 */
export function getResourceSlug(resource: { slug?: string; key?: string }): string | undefined {
  if (resource.slug) {
    return resource.slug;
  }
  if (resource.key) {
    return extractSlugFromKey(resource.key);
  }
  return undefined;
}

/**
 * Enrich a resource with its frontend URL
 * Handles both v1 API (slug field) and v2 API (key field)
 */
export function enrichWithWebUrl<T extends { slug?: string; key?: string }>(
  resource: T,
  resourceType: ResourceType
): T & { web_url: string; slug: string } {
  const slug = getResourceSlug(resource) ?? 'unknown';
  return {
    ...resource,
    slug, // Ensure slug is always present
    web_url: buildWebUrl(resourceType, slug)
  };
}

/**
 * Enrich an array of resources with frontend URLs
 * Handles both v1 API (slug field) and v2 API (key field)
 */
export function enrichArrayWithWebUrls<T extends { slug?: string; key?: string }>(
  resources: T[],
  resourceType: ResourceType
): Array<T & { web_url: string; slug: string }> {
  return resources.map(r => enrichWithWebUrl(r, resourceType));
}

// =============================================================================
// URL Parsing
// =============================================================================

/**
 * Extract slug from an Open5e API URL
 *
 * @example
 * extractSlugFromApiUrl('https://api.open5e.com/v2/spells/fireball/')
 * // => 'fireball'
 */
export function extractSlugFromApiUrl(url: string): string | null {
  const match = url.match(/\/([a-z0-9-]+)\/?$/);
  return match ? match[1] : null;
}

/**
 * Determine resource type from an API URL
 *
 * @example
 * extractResourceTypeFromUrl('https://api.open5e.com/v2/spells/fireball/')
 * // => 'spells'
 */
export function extractResourceTypeFromUrl(url: string): ResourceType | null {
  const match = url.match(/\/v[12]\/([a-z]+)\//);
  if (!match) return null;

  const type = match[1] as ResourceType;
  if (Object.keys(WEB_PATHS).includes(type)) {
    return type;
  }
  return null;
}

// =============================================================================
// Endpoint Information
// =============================================================================

/**
 * Get information about all available endpoints
 */
export function getEndpointInfo(): Array<{
  resource_type: ResourceType;
  api_version: 'v1' | 'v2';
  api_url: string;
  web_url: string;
}> {
  return (Object.keys(WEB_PATHS) as ResourceType[]).map(type => ({
    resource_type: type,
    api_version: getApiVersion(type),
    api_url: buildApiEndpoint(type),
    web_url: buildListUrl(type)
  }));
}
