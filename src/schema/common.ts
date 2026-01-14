/**
 * Common schema definitions shared across all resource types
 * @module schema/common
 */

import { z } from 'zod';

// =============================================================================
// Resource Types
// =============================================================================

/**
 * All available resource types in Open5e API
 */
export const ResourceTypeSchema = z.enum([
  'spells',
  'monsters',
  'classes',
  'subclasses',
  'races',
  'subraces',
  'items',
  'magicitems',
  'weapons',
  'armor',
  'feats',
  'backgrounds',
  'conditions',
  'sections',
  'planes'
]);

export type ResourceType = z.infer<typeof ResourceTypeSchema>;

// =============================================================================
// Slug Validation
// =============================================================================

/**
 * Slug format: lowercase alphanumeric with hyphens and underscores
 * v1 API uses hyphens: "fireball", "adult-red-dragon"
 * v2 API uses underscores with document prefix: "srd-2014_fireball", "tob_aboleth-nihilith"
 */
export const SlugSchema = z
  .string()
  .min(1, 'Slug cannot be empty')
  .max(200, 'Slug too long (max 200 characters)')
  .regex(
    /^[a-z0-9_-]+$/,
    'Slug must contain only lowercase letters, numbers, hyphens, and underscores'
  );

/**
 * v2 API key format: {document}_{slug}
 * Examples: "srd-2014_fireball", "tob_aboleth-nihilith"
 */
export const V2KeySchema = z
  .string()
  .min(1)
  .max(250)
  .regex(
    /^[a-z0-9-]+_[a-z0-9-]+$/,
    'V2 key must be in format {document}_{slug}'
  );

export type Slug = z.infer<typeof SlugSchema>;

/**
 * Generate a slug from a name
 * @param name - The name to convert to a slug
 * @returns A valid slug
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['']/g, '')           // Remove apostrophes
    .replace(/[^a-z0-9\s-]/g, '')   // Remove special chars
    .replace(/\s+/g, '-')           // Spaces to hyphens
    .replace(/-+/g, '-')            // Collapse multiple hyphens
    .replace(/^-|-$/g, '');         // Trim leading/trailing hyphens
}

// =============================================================================
// Document Reference
// =============================================================================

/**
 * Known document slugs (source books) in Open5e
 */
export const KNOWN_DOCUMENT_SLUGS = [
  'srd-2014',      // System Reference Document 5.1 (WotC)
  'srd-2024',      // System Reference Document 5.2 (WotC)
  'tob',           // Tome of Beasts (Kobold Press)
  'tob-2023',      // Tome of Beasts 1 2023 Edition
  'tob2',          // Tome of Beasts 2
  'tob3',          // Tome of Beasts 3
  'ccdx',          // Creature Codex
  'deepm',         // Deep Magic
  'deepmx',        // Deep Magic Extended
  'a5e-ag',        // Adventurer's Guide (A5E)
  'a5e-ddg',       // Dungeon Delver's Guide (A5E)
  'a5e-gpg',       // Gate Pass Gazette (A5E)
  'a5e-mm',        // Monstrous Menagerie (A5E)
  'bfrd',          // Black Flag SRD
  'toh',           // Tome of Heroes
  'vom',           // Vault of Magic
  'wz',            // Warlock Zine
  'tdcs',          // Tal'dorei Campaign Setting
  'kp',            // Kobold Press Compilation
  'core',          // 5e Core Concepts
  'open5e',        // Open5e Originals
  'open5e-2024'    // Open5e Originals (2024)
] as const;

export const DocumentSlugSchema = z.enum(KNOWN_DOCUMENT_SLUGS);
export type DocumentSlug = z.infer<typeof DocumentSlugSchema>;

/**
 * Document reference embedded in resources
 */
export const DocumentRefSchema = z.object({
  slug: SlugSchema,
  title: z.string(),
  url: z.string().url().optional(),
  license_url: z.string().url().optional()
});

export type DocumentRef = z.infer<typeof DocumentRefSchema>;

// =============================================================================
// Pagination
// =============================================================================

/**
 * Pagination input parameters
 */
export const PaginationParamsSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
});

export type PaginationParams = z.infer<typeof PaginationParamsSchema>;

/**
 * Pagination response metadata
 */
export const PaginationResponseSchema = z.object({
  count: z.number().int().describe('Total number of matching resources'),
  limit: z.number().int().describe('Number of results per page'),
  offset: z.number().int().describe('Current offset'),
  next_offset: z.number().int().nullable().describe('Offset for next page, or null if no more'),
  has_more: z.boolean().describe('Whether more results exist')
});

export type PaginationResponse = z.infer<typeof PaginationResponseSchema>;

// =============================================================================
// Base Resource
// =============================================================================

/**
 * Base fields present on all resources
 */
export const BaseResourceSchema = z.object({
  slug: SlugSchema,
  name: z.string().min(1, 'Name is required'),
  desc: z.string().describe('Description or main text content'),
  document__slug: SlugSchema.describe('Source document slug'),
  document__title: z.string().optional().describe('Source document title')
});

export type BaseResource = z.infer<typeof BaseResourceSchema>;

// =============================================================================
// Frontend URLs
// =============================================================================

/**
 * Web URL added to responses for frontend linking
 */
export const WithWebUrlSchema = z.object({
  web_url: z.string().url().describe('Link to Open5e website page')
});

export type WithWebUrl = z.infer<typeof WithWebUrlSchema>;

// =============================================================================
// API Response Wrappers
// =============================================================================

/**
 * Standard Open5e API list response format
 */
export function createListResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    count: z.number().int(),
    next: z.string().url().nullable(),
    previous: z.string().url().nullable(),
    results: z.array(itemSchema)
  });
}

/**
 * Our enriched response format with web URLs
 */
export function createEnrichedListResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    count: z.number().int(),
    results: z.array(itemSchema.and(WithWebUrlSchema)),
    pagination: PaginationResponseSchema
  });
}
