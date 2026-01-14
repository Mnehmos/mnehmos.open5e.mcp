# Open5e MCP Server - Product Requirements Document

> **Version**: 0.1.0 (MVP)
> **Status**: Draft
> **Last Updated**: 2026-01-13
> **Author**: Mnehmos

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Tool Inventory](#3-tool-inventory)
4. [Schema Definitions](#4-schema-definitions)
5. [Frontend URL Linking Strategy](#5-frontend-url-linking-strategy)
6. [Data Flow Diagrams](#6-data-flow-diagrams)
7. [Invariant Catalog](#7-invariant-catalog)
8. [Error Taxonomy](#8-error-taxonomy)
9. [Caching Strategy](#9-caching-strategy)
10. [Integration Points](#10-integration-points)
11. [TDD Test Structure](#11-tdd-test-structure)
12. [MVP Scope](#12-mvp-scope)
13. [Future Scope](#13-future-scope)

---

## 1. Executive Summary

### Purpose

The Open5e MCP Server (`mnehmos.open5e.mcp`) serves two distinct purposes:

1. **Consumer Mode**: Query the Open5e public API for D&D 5e game data (spells, monsters, items, classes, etc.) with enriched responses that include frontend web links for human reference.

2. **Contributor Mode**: An LLM-centric workflow for contributing to the open5e-api repository, assisting with data cleanup, schema validation, slug stability verification, and PR generation.

### Core Philosophy

Following the Mnehmos workspace principles:

- **Scalpel, not hammer**: Constrained scope, batch operations, minimal token usage
- **Database is intelligence**: Externalize all state to cache/storage
- **LLM describes, engine validates**: Zod schemas enforce invariants
- **Frontend links**: Every API response includes corresponding Open5e website URLs

### Key Differentiators

| Feature | Description |
|---------|-------------|
| **Dual Mode** | Consumer queries + Contributor workflows in one server |
| **Frontend Links** | Every resource includes `web_url` pointing to Open5e website |
| **Batch Operations** | All single-item tools have batch variants |
| **Slug Immutability** | Enforced validation prevents accidental slug changes |
| **TDD-First** | Red-Green-Blue cycle with approval test compatibility |

---

## 2. Architecture Overview

### Component Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                      mnehmos.open5e.mcp                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │   Consumer   │  │  Contributor │  │       Meta Tools         │  │
│  │    Tools     │  │    Tools     │  │                          │  │
│  ├──────────────┤  ├──────────────┤  ├──────────────────────────┤  │
│  │ search       │  │ validate     │  │ list_documents           │  │
│  │ get          │  │ diff         │  │ list_endpoints           │  │
│  │ list         │  │ normalize    │  │ get_schema               │  │
│  │ batch_get    │  │ check_slug   │  │ health_check             │  │
│  │ batch_search │  │ generate_pr  │  │                          │  │
│  └──────┬───────┘  └──────┬───────┘  └────────────┬─────────────┘  │
│         │                 │                       │                 │
│         └─────────────────┼───────────────────────┘                 │
│                           │                                         │
│                   ┌───────▼───────┐                                 │
│                   │  URL Builder  │                                 │
│                   │  (Frontend)   │                                 │
│                   └───────┬───────┘                                 │
│                           │                                         │
│         ┌─────────────────┼─────────────────┐                       │
│         │                 │                 │                       │
│  ┌──────▼──────┐  ┌───────▼───────┐  ┌──────▼──────┐               │
│  │    Cache    │  │  API Client   │  │   Schema    │               │
│  │   Layer     │  │  (Open5e)     │  │  Validator  │               │
│  └─────────────┘  └───────────────┘  └─────────────┘               │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
              ┌────────────────────────┐
              │   https://api.open5e.com   │
              │   https://open5e.com       │
              └────────────────────────┘
```

### File Structure

```
mnehmos.open5e.mcp/
├── src/
│   ├── index.ts                 # Entry point, MCP server, tool registration
│   ├── config.ts                # Configuration management
│   ├── schema/                  # Zod schemas for all resource types
│   │   ├── index.ts             # Schema exports
│   │   ├── common.ts            # Shared types (pagination, document refs)
│   │   ├── spell.ts             # Spell schema
│   │   ├── monster.ts           # Monster schema
│   │   ├── class.ts             # Class schema
│   │   ├── race.ts              # Race schema
│   │   ├── item.ts              # Equipment/magic items schema
│   │   ├── feat.ts              # Feat schema
│   │   ├── background.ts        # Background schema
│   │   └── condition.ts         # Condition schema
│   ├── api/
│   │   ├── client.ts            # Open5e API HTTP client
│   │   ├── urls.ts              # Frontend URL builder
│   │   ├── consumer/            # Consumer tool handlers
│   │   │   ├── search.ts        # Cross-resource search
│   │   │   ├── get.ts           # Get by slug
│   │   │   ├── list.ts          # List with filters
│   │   │   └── batch.ts         # Batch operations
│   │   └── contributor/         # Contributor tool handlers
│   │       ├── validate.ts      # Schema validation
│   │       ├── diff.ts          # Compare against live API
│   │       ├── normalize.ts     # Format normalization
│   │       ├── slug.ts          # Slug stability checks
│   │       └── pr.ts            # PR generation helpers
│   ├── cache/
│   │   ├── manager.ts           # Cache lifecycle management
│   │   └── store.ts             # In-memory/file cache implementation
│   └── utils/
│       ├── markdown.ts          # Markdown normalization
│       ├── pagination.ts        # Pagination helpers
│       └── errors.ts            # Error formatting
├── tests/
│   ├── schema/                  # Schema validation tests
│   ├── api/                     # Tool handler tests
│   │   ├── consumer/
│   │   └── contributor/
│   └── integration/             # End-to-end MCP protocol tests
├── docs/
│   ├── PRD.md                   # This document
│   └── API.md                   # Tool documentation
├── package.json
├── tsconfig.json
├── README.md
├── PROJECT_KNOWLEDGE.md
└── CLAUDE.md
```

---

## 3. Tool Inventory

### 3.1 Consumer Tools

#### `search`

**Category**: `consumer`

**Description**: Search across any Open5e resource type with filters. Returns results with frontend web links.

**Signature**:
```typescript
interface SearchArgs {
  query: string;                    // Search text (required)
  resource_type?: ResourceType;     // spells | monsters | classes | races | items | feats | backgrounds | conditions
  document_slug?: string;           // Filter by source book (srd-2014, tob, etc.)
  limit?: number;                   // Max results (default: 20, max: 100)
  offset?: number;                  // Pagination offset (default: 0)
}

interface SearchResult {
  count: number;
  results: Array<{
    slug: string;
    name: string;
    resource_type: ResourceType;
    document_slug: string;
    excerpt: string;                // Truncated description
    api_url: string;                // Full API URL
    web_url: string;                // Open5e website URL
  }>;
  pagination: {
    next_offset: number | null;
    has_more: boolean;
  };
}
```

**Invariants**:
- `query` must be non-empty string
- `limit` capped at 100
- `resource_type` must be valid enum value if provided
- `document_slug` validated against known documents

**Example**:
```typescript
// Input
{ query: "fireball", resource_type: "spells", document_slug: "srd-2014" }

// Output
{
  count: 1,
  results: [{
    slug: "fireball",
    name: "Fireball",
    resource_type: "spells",
    document_slug: "srd-2014",
    excerpt: "A bright streak flashes from your pointing finger...",
    api_url: "https://api.open5e.com/v2/spells/fireball/",
    web_url: "https://open5e.com/spells/fireball"
  }],
  pagination: { next_offset: null, has_more: false }
}
```

---

#### `get`

**Category**: `consumer`

**Description**: Retrieve a single resource by slug with full details and frontend link.

**Signature**:
```typescript
interface GetArgs {
  resource_type: ResourceType;      // Required: type of resource
  slug: string;                     // Required: unique identifier
  document_slug?: string;           // Optional: disambiguate if slug exists in multiple sources
}

interface GetResult<T> {
  data: T;                          // Full resource data (spell, monster, etc.)
  metadata: {
    api_url: string;
    web_url: string;
    document: {
      slug: string;
      title: string;
      license: string;
    };
    cached_at?: string;             // ISO timestamp if from cache
  };
}
```

**Invariants**:
- `slug` must match pattern `^[a-z0-9-]+$`
- `resource_type` must be valid
- Returns 404 error if not found

**Example**:
```typescript
// Input
{ resource_type: "monsters", slug: "adult-red-dragon" }

// Output
{
  data: {
    slug: "adult-red-dragon",
    name: "Adult Red Dragon",
    size: "Huge",
    type: "dragon",
    alignment: "chaotic evil",
    armor_class: 19,
    hit_points: 256,
    // ... full monster statblock
  },
  metadata: {
    api_url: "https://api.open5e.com/v1/monsters/adult-red-dragon/",
    web_url: "https://open5e.com/monsters/adult-red-dragon",
    document: {
      slug: "srd-2014",
      title: "System Reference Document 5.1",
      license: "CC-BY-4.0"
    }
  }
}
```

---

#### `list`

**Category**: `consumer`

**Description**: List resources of a given type with optional filters.

**Signature**:
```typescript
interface ListArgs {
  resource_type: ResourceType;      // Required
  document_slug?: string;           // Filter by source
  filters?: Record<string, string | number | boolean>;  // Type-specific filters
  ordering?: string;                // Field to sort by
  limit?: number;                   // Default: 20, max: 100
  offset?: number;                  // Pagination offset
}

interface ListResult<T> {
  count: number;                    // Total matching resources
  results: Array<T & {
    web_url: string;                // Frontend link injected
  }>;
  pagination: {
    limit: number;
    offset: number;
    next_offset: number | null;
    has_more: boolean;
  };
}
```

**Type-Specific Filters**:

| Resource | Available Filters |
|----------|-------------------|
| spells | `level`, `school`, `ritual`, `concentration`, `classes` |
| monsters | `cr`, `size`, `type`, `alignment` |
| classes | (none) |
| races | (none) |
| items | `rarity`, `requires_attunement` |
| feats | (none) |
| backgrounds | (none) |

**Example**:
```typescript
// Input
{
  resource_type: "spells",
  filters: { level: 3, school: "evocation" },
  limit: 5
}

// Output
{
  count: 28,
  results: [
    { slug: "fireball", name: "Fireball", level: 3, school: "Evocation", web_url: "https://open5e.com/spells/fireball", ... },
    { slug: "lightning-bolt", name: "Lightning Bolt", level: 3, school: "Evocation", web_url: "https://open5e.com/spells/lightning-bolt", ... },
    // ...
  ],
  pagination: { limit: 5, offset: 0, next_offset: 5, has_more: true }
}
```

---

#### `batch_get`

**Category**: `consumer`

**Description**: Retrieve multiple resources in a single call. Supports mixed resource types.

**Signature**:
```typescript
interface BatchGetArgs {
  requests: Array<{
    resource_type: ResourceType;
    slug: string;
    document_slug?: string;
  }>;
}

interface BatchGetResult {
  summary: {
    total: number;
    successful: number;
    failed: number;
    elapsed_ms: number;
  };
  results: Array<{
    request: { resource_type: ResourceType; slug: string };
    success: boolean;
    data?: any;                     // Resource data if successful
    error?: string;                 // Error message if failed
    web_url?: string;               // Frontend link if successful
  }>;
}
```

**Invariants**:
- Maximum 50 requests per batch
- Partial failures don't abort the batch

**Example**:
```typescript
// Input
{
  requests: [
    { resource_type: "spells", slug: "fireball" },
    { resource_type: "monsters", slug: "goblin" },
    { resource_type: "spells", slug: "nonexistent-spell" }
  ]
}

// Output
{
  summary: { total: 3, successful: 2, failed: 1, elapsed_ms: 245 },
  results: [
    { request: { resource_type: "spells", slug: "fireball" }, success: true, data: {...}, web_url: "https://open5e.com/spells/fireball" },
    { request: { resource_type: "monsters", slug: "goblin" }, success: true, data: {...}, web_url: "https://open5e.com/monsters/goblin" },
    { request: { resource_type: "spells", slug: "nonexistent-spell" }, success: false, error: "Not found" }
  ]
}
```

---

#### `batch_search`

**Category**: `consumer`

**Description**: Execute multiple search queries in parallel.

**Signature**:
```typescript
interface BatchSearchArgs {
  searches: Array<SearchArgs>;      // Array of search configurations
}

interface BatchSearchResult {
  summary: {
    total_queries: number;
    total_results: number;
    elapsed_ms: number;
  };
  results: Array<{
    query: string;
    count: number;
    results: SearchResult['results'];
  }>;
}
```

**Invariants**:
- Maximum 10 searches per batch
- Each search follows `search` tool limits

---

### 3.2 Contributor Tools

#### `validate_entry`

**Category**: `contributor`

**Description**: Validate a draft entry against the Open5e schema for its resource type.

**Signature**:
```typescript
interface ValidateEntryArgs {
  resource_type: ResourceType;
  data: Record<string, unknown>;    // Draft entry to validate
  strict?: boolean;                 // Fail on warnings (default: false)
}

interface ValidateEntryResult {
  valid: boolean;
  errors: Array<{
    path: string;                   // JSON path to error (e.g., "actions[0].damage_dice")
    message: string;
    code: string;                   // Error code (e.g., "invalid_type", "missing_required")
  }>;
  warnings: Array<{
    path: string;
    message: string;
    code: string;
  }>;
  suggestions: string[];            // Improvement hints
}
```

**Invariants**:
- Required fields are validated per resource type
- Slug format is validated (`^[a-z0-9-]+$`)
- Numeric ranges are validated (e.g., spell levels 0-9, CR 0-30)

**Example**:
```typescript
// Input
{
  resource_type: "spells",
  data: {
    name: "My Custom Spell",
    level: 15,  // Invalid: max is 9
    // Missing: slug, school, desc
  }
}

// Output
{
  valid: false,
  errors: [
    { path: "slug", message: "Required field missing", code: "missing_required" },
    { path: "school", message: "Required field missing", code: "missing_required" },
    { path: "desc", message: "Required field missing", code: "missing_required" },
    { path: "level", message: "Value must be between 0 and 9", code: "out_of_range" }
  ],
  warnings: [],
  suggestions: [
    "Generate slug from name: 'my-custom-spell'",
    "Common schools: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation"
  ]
}
```

---

#### `check_slug`

**Category**: `contributor`

**Description**: Check if a slug exists, would collide, or has been modified from an existing entry.

**Signature**:
```typescript
interface CheckSlugArgs {
  resource_type: ResourceType;
  slug: string;
  original_slug?: string;           // If editing, the original slug to compare
  document_slug?: string;           // Source book context
}

interface CheckSlugResult {
  exists: boolean;                  // Slug already exists in API
  is_mutation: boolean;             // Slug differs from original_slug
  collision_risk: 'none' | 'same_document' | 'other_document';
  existing_entry?: {
    name: string;
    document_slug: string;
    web_url: string;
  };
  suggestions: string[];
}
```

**Invariants**:
- **CRITICAL**: If `original_slug` is provided and differs from `slug`, this is a mutation and should be flagged
- Slug format validated before checking

**Example**:
```typescript
// Input (attempting to change a slug - DANGEROUS)
{
  resource_type: "monsters",
  slug: "red-dragon-adult",         // New slug
  original_slug: "adult-red-dragon" // Original slug
}

// Output
{
  exists: false,
  is_mutation: true,               // DANGER FLAG
  collision_risk: "none",
  existing_entry: {
    name: "Adult Red Dragon",
    document_slug: "srd-2014",
    web_url: "https://open5e.com/monsters/adult-red-dragon"
  },
  suggestions: [
    "WARNING: Changing slugs breaks external references. Original slug: 'adult-red-dragon'",
    "If renaming is intentional, ensure all references are updated",
    "Consider keeping original slug and updating only the name field"
  ]
}
```

---

#### `diff`

**Category**: `contributor`

**Description**: Compare a draft entry against the live API version.

**Signature**:
```typescript
interface DiffArgs {
  resource_type: ResourceType;
  slug: string;
  draft: Record<string, unknown>;
  ignore_fields?: string[];         // Fields to exclude from diff (e.g., "document__url")
}

interface DiffResult {
  has_changes: boolean;
  live_exists: boolean;
  changes: Array<{
    path: string;
    type: 'added' | 'removed' | 'modified';
    live_value?: unknown;
    draft_value?: unknown;
  }>;
  summary: string;                  // Human-readable summary
  approval_test_impact: {
    files_affected: string[];       // .approved. files that would change
    prediction: 'safe' | 'needs_review' | 'breaking';
  };
}
```

**Example**:
```typescript
// Input
{
  resource_type: "spells",
  slug: "fireball",
  draft: {
    slug: "fireball",
    name: "Fireball",
    desc: "A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame. (Updated description)",
    // ... rest of spell
  }
}

// Output
{
  has_changes: true,
  live_exists: true,
  changes: [
    {
      path: "desc",
      type: "modified",
      live_value: "A bright streak flashes from your pointing finger...",
      draft_value: "A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame. (Updated description)"
    }
  ],
  summary: "1 field modified: desc",
  approval_test_impact: {
    files_affected: ["api/tests/approved_files/spells/fireball.approved.json"],
    prediction: "needs_review"
  }
}
```

---

#### `normalize`

**Category**: `contributor`

**Description**: Normalize markdown formatting and standardize field values.

**Signature**:
```typescript
interface NormalizeArgs {
  resource_type: ResourceType;
  data: Record<string, unknown>;
  options?: {
    fix_markdown?: boolean;         // Normalize markdown syntax (default: true)
    fix_whitespace?: boolean;       // Trim/normalize whitespace (default: true)
    standardize_names?: boolean;    // Capitalize names properly (default: false)
    generate_slug?: boolean;        // Generate slug from name if missing (default: false)
  };
}

interface NormalizeResult {
  normalized: Record<string, unknown>;
  changes_made: Array<{
    path: string;
    from: string;
    to: string;
    reason: string;
  }>;
  unchanged: boolean;
}
```

---

#### `generate_pr_json`

**Category**: `contributor`

**Description**: Generate PR-ready JSON output for a new or modified entry.

**Signature**:
```typescript
interface GeneratePrJsonArgs {
  resource_type: ResourceType;
  data: Record<string, unknown>;
  document_slug: string;            // Target source book
  operation: 'add' | 'modify';
}

interface GeneratePrJsonResult {
  json_output: string;              // Formatted JSON ready for file
  file_path: string;                // Suggested path in open5e-api repo
  validation: ValidateEntryResult;  // Validation status
  checklist: string[];              // PR checklist items
}
```

---

### 3.3 Meta Tools

#### `list_documents`

**Category**: `meta`

**Description**: List all available source documents (books) with their metadata.

**Signature**:
```typescript
interface ListDocumentsResult {
  documents: Array<{
    slug: string;                   // e.g., "srd-2014", "tob"
    title: string;                  // e.g., "System Reference Document 5.1"
    publisher: string;
    license: string;
    game_system: string;            // e.g., "5e 2014", "5e 2024", "A5E"
    resource_counts: {
      spells: number;
      monsters: number;
      classes: number;
      // ...
    };
    web_url: string;                // e.g., "https://open5e.com/sources/srd-2014"
  }>;
}
```

---

#### `list_endpoints`

**Category**: `meta`

**Description**: List all available API endpoints with their versions.

**Signature**:
```typescript
interface ListEndpointsResult {
  endpoints: Array<{
    resource_type: ResourceType;
    api_version: 'v1' | 'v2';
    url: string;
    supports_filters: string[];
    example_url: string;
  }>;
}
```

---

#### `get_schema`

**Category**: `meta`

**Description**: Get the JSON schema for a resource type.

**Signature**:
```typescript
interface GetSchemaArgs {
  resource_type: ResourceType;
}

interface GetSchemaResult {
  json_schema: object;              // JSON Schema object
  required_fields: string[];
  optional_fields: string[];
  examples: Record<string, unknown>[];
}
```

---

#### `health_check`

**Category**: `meta`

**Description**: Check API connectivity and cache status.

**Signature**:
```typescript
interface HealthCheckResult {
  api_reachable: boolean;
  api_latency_ms: number;
  cache_status: {
    entries: number;
    size_bytes: number;
    oldest_entry: string | null;
  };
  version: string;
}
```

---

## 4. Schema Definitions

### 4.1 Common Types

```typescript
// src/schema/common.ts

import { z } from 'zod';

// Resource type enum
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

// Slug pattern: lowercase alphanumeric with hyphens
export const SlugSchema = z.string()
  .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
  .min(1)
  .max(200);

// Document reference
export const DocumentRefSchema = z.object({
  slug: SlugSchema,
  title: z.string(),
  url: z.string().url().optional(),
  license_url: z.string().url().optional()
});

// Pagination parameters
export const PaginationParamsSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
});

// Pagination response
export const PaginationResponseSchema = z.object({
  count: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
  next_offset: z.number().int().nullable(),
  has_more: z.boolean()
});

// Base resource with common fields
export const BaseResourceSchema = z.object({
  slug: SlugSchema,
  name: z.string().min(1),
  desc: z.string(),
  document__slug: SlugSchema,
  document__title: z.string().optional()
});

// Frontend URL (injected by our server)
export const WithWebUrlSchema = z.object({
  web_url: z.string().url()
});
```

### 4.2 Spell Schema

```typescript
// src/schema/spell.ts

import { z } from 'zod';
import { SlugSchema, DocumentRefSchema } from './common.js';

export const SpellLevelSchema = z.number().int().min(0).max(9);

export const SpellSchoolSchema = z.enum([
  'Abjuration',
  'Conjuration',
  'Divination',
  'Enchantment',
  'Evocation',
  'Illusion',
  'Necromancy',
  'Transmutation'
]);

export const SpellSchema = z.object({
  // Identity
  url: z.string().url().optional(),
  key: z.string().optional(),
  slug: SlugSchema,
  name: z.string().min(1),

  // Source
  document: DocumentRefSchema.optional(),

  // Core properties
  level: SpellLevelSchema,
  school: SpellSchoolSchema,
  desc: z.string(),
  higher_level: z.string().optional(),

  // Casting
  casting_time: z.string(),
  verbal: z.boolean(),
  somatic: z.boolean(),
  material: z.boolean(),
  material_specified: z.string().optional(),
  material_cost: z.string().optional(),
  material_consumed: z.boolean().optional(),

  // Duration & Concentration
  duration: z.string(),
  concentration: z.boolean(),
  ritual: z.boolean(),

  // Range & Area
  range: z.string().optional(),
  range_text: z.string().optional(),
  range_unit: z.string().optional(),
  target_type: z.string().optional(),
  target_count: z.string().optional(),
  shape_type: z.string().optional(),
  shape_size: z.number().optional(),
  shape_size_unit: z.string().optional(),

  // Effects
  saving_throw_ability: z.string().optional(),
  attack_roll: z.boolean().optional(),
  damage_roll: z.string().optional(),
  damage_types: z.array(z.string()).optional(),

  // Class associations
  classes: z.array(z.string()).optional(),

  // Casting options (for spells with multiple modes)
  casting_options: z.array(z.object({
    type: z.string(),
    damage_roll: z.string().optional(),
    duration: z.string().optional()
  })).optional(),

  // Reactions
  reaction_condition: z.string().optional()
});

export type Spell = z.infer<typeof SpellSchema>;

// Validation for new spell entries
export const NewSpellSchema = SpellSchema.omit({
  url: true,
  key: true,
  document: true
}).extend({
  document__slug: SlugSchema
});
```

### 4.3 Monster Schema

```typescript
// src/schema/monster.ts

import { z } from 'zod';
import { SlugSchema } from './common.js';

export const SizeSchema = z.enum([
  'Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'
]);

export const MonsterTypeSchema = z.enum([
  'aberration', 'beast', 'celestial', 'construct', 'dragon',
  'elemental', 'fey', 'fiend', 'giant', 'humanoid',
  'monstrosity', 'ooze', 'plant', 'undead'
]);

export const AbilityScoreSchema = z.number().int().min(1).max(30);

export const ChallengeRatingSchema = z.union([
  z.literal(0),
  z.literal(0.125),
  z.literal(0.25),
  z.literal(0.5),
  z.number().int().min(1).max(30)
]);

export const ActionSchema = z.object({
  name: z.string(),
  desc: z.string(),
  attack_bonus: z.number().optional(),
  damage_dice: z.string().optional(),
  damage_bonus: z.number().optional()
});

export const SpecialAbilitySchema = z.object({
  name: z.string(),
  desc: z.string()
});

export const SpeedSchema = z.object({
  walk: z.number().optional(),
  fly: z.number().optional(),
  swim: z.number().optional(),
  climb: z.number().optional(),
  burrow: z.number().optional(),
  hover: z.boolean().optional()
});

export const MonsterSchema = z.object({
  // Identity
  slug: SlugSchema,
  name: z.string(),
  desc: z.string().optional(),

  // Basic info
  size: SizeSchema,
  type: MonsterTypeSchema,
  subtype: z.string().optional(),
  group: z.string().optional(),
  alignment: z.string(),

  // Defense
  armor_class: z.number().int(),
  armor_desc: z.string().optional(),
  hit_points: z.number().int(),
  hit_dice: z.string(),

  // Movement
  speed: SpeedSchema,

  // Ability scores
  strength: AbilityScoreSchema,
  dexterity: AbilityScoreSchema,
  constitution: AbilityScoreSchema,
  intelligence: AbilityScoreSchema,
  wisdom: AbilityScoreSchema,
  charisma: AbilityScoreSchema,

  // Saves (optional modifiers)
  strength_save: z.number().optional(),
  dexterity_save: z.number().optional(),
  constitution_save: z.number().optional(),
  intelligence_save: z.number().optional(),
  wisdom_save: z.number().optional(),
  charisma_save: z.number().optional(),

  // Skills
  perception: z.number().optional(),
  stealth: z.number().optional(),
  // ... other skills

  // Resistances & Immunities
  damage_vulnerabilities: z.string(),
  damage_resistances: z.string(),
  damage_immunities: z.string(),
  condition_immunities: z.string(),

  // Senses & Languages
  senses: z.string(),
  languages: z.string(),

  // Challenge
  challenge_rating: z.string(),
  cr: ChallengeRatingSchema,

  // Abilities
  special_abilities: z.array(SpecialAbilitySchema).optional(),
  actions: z.array(ActionSchema).optional(),
  bonus_actions: z.array(ActionSchema).optional(),
  reactions: z.array(ActionSchema).optional(),
  legendary_desc: z.string().optional(),
  legendary_actions: z.array(ActionSchema).optional(),

  // Lair
  lair_actions: z.array(ActionSchema).optional(),
  lair_desc: z.string().optional(),

  // Environment
  environments: z.array(z.string()).optional(),

  // Metadata
  img_main: z.string().url().optional(),
  page_no: z.number().optional(),
  document__slug: SlugSchema,
  document__title: z.string().optional()
});

export type Monster = z.infer<typeof MonsterSchema>;
```

### 4.4 Class Schema (Abbreviated)

```typescript
// src/schema/class.ts

import { z } from 'zod';
import { SlugSchema } from './common.js';

export const ClassSchema = z.object({
  slug: SlugSchema,
  name: z.string(),
  desc: z.string(),
  hit_dice: z.string(),
  hp_at_1st_level: z.string(),
  hp_at_higher_levels: z.string(),
  prof_armor: z.string(),
  prof_weapons: z.string(),
  prof_tools: z.string(),
  prof_saving_throws: z.string(),
  prof_skills: z.string(),
  equipment: z.string(),
  spellcasting_ability: z.string().optional(),
  subtypes_name: z.string().optional(),
  document__slug: SlugSchema
});

export type Class = z.infer<typeof ClassSchema>;
```

---

## 5. Frontend URL Linking Strategy

### URL Pattern Mapping

The Open5e website uses consistent URL patterns for all resource types:

```typescript
// src/api/urls.ts

const OPEN5E_BASE_URL = 'https://open5e.com';

/**
 * URL patterns for each resource type
 * Format: https://open5e.com/{path}/{slug}
 */
const URL_PATTERNS: Record<ResourceType, string> = {
  spells: '/spells',
  monsters: '/monsters',
  classes: '/classes',
  subclasses: '/classes',          // Subclasses under class pages
  races: '/races',
  subraces: '/races',              // Subraces under race pages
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
 * Build a frontend URL for any resource
 */
export function buildWebUrl(resourceType: ResourceType, slug: string): string {
  const basePath = URL_PATTERNS[resourceType];
  return `${OPEN5E_BASE_URL}${basePath}/${slug}`;
}

/**
 * Build a source document URL
 */
export function buildDocumentUrl(documentSlug: string): string {
  return `${OPEN5E_BASE_URL}/sources/${documentSlug}`;
}

/**
 * Build a filtered list URL (e.g., spells by class)
 */
export function buildFilteredListUrl(
  resourceType: ResourceType,
  filterType: string,
  filterValue: string
): string {
  const basePath = URL_PATTERNS[resourceType];
  return `${OPEN5E_BASE_URL}${basePath}/by-${filterType}/${filterValue}`;
}

// Examples:
// buildWebUrl('spells', 'fireball')
//   → 'https://open5e.com/spells/fireball'
// buildWebUrl('monsters', 'adult-red-dragon')
//   → 'https://open5e.com/monsters/adult-red-dragon'
// buildWebUrl('magicitems', 'vorpal-sword')
//   → 'https://open5e.com/magic-items/vorpal-sword'
// buildFilteredListUrl('spells', 'class', 'wizard')
//   → 'https://open5e.com/spells/by-class/wizard'
```

### Response Enrichment

Every API response is enriched with `web_url` before returning to the client:

```typescript
/**
 * Enrich a resource with its frontend URL
 */
export function enrichWithWebUrl<T extends { slug: string }>(
  resource: T,
  resourceType: ResourceType
): T & { web_url: string } {
  return {
    ...resource,
    web_url: buildWebUrl(resourceType, resource.slug)
  };
}

/**
 * Enrich an array of resources
 */
export function enrichArrayWithWebUrls<T extends { slug: string }>(
  resources: T[],
  resourceType: ResourceType
): Array<T & { web_url: string }> {
  return resources.map(r => enrichWithWebUrl(r, resourceType));
}
```

### Usage in Tool Responses

```typescript
// In consumer/get.ts
async function handleGet(args: GetArgs): Promise<GetResult> {
  const data = await apiClient.fetch(args.resource_type, args.slug);

  return {
    data: enrichWithWebUrl(data, args.resource_type),
    metadata: {
      api_url: buildApiUrl(args.resource_type, args.slug),
      web_url: buildWebUrl(args.resource_type, args.slug),
      document: {
        slug: data.document__slug,
        title: data.document__title,
        license: data.document__license_url
      }
    }
  };
}
```

---

## 6. Data Flow Diagrams

### 6.1 Consumer Query Flow

```
┌─────────┐     ┌─────────────────┐     ┌────────────────┐     ┌──────────────┐
│   LLM   │────▶│  MCP Server     │────▶│  Cache Layer   │────▶│  Open5e API  │
│         │     │  (Tool Router)  │     │                │     │              │
└─────────┘     └────────┬────────┘     └───────┬────────┘     └──────────────┘
                         │                      │                      │
                         │  1. Parse args       │                      │
                         │  2. Validate schema  │                      │
                         │                      │                      │
                         │                 ┌────▼─────┐                │
                         │                 │  Cache   │                │
                         │                 │  Hit?    │                │
                         │                 └────┬─────┘                │
                         │                      │                      │
                         │         ┌────────────┴────────────┐         │
                         │         │                         │         │
                         │    [Yes]▼                    [No] ▼         │
                         │  Return cached             Fetch from       │
                         │  + web_url                 API + cache      │
                         │         │                         │         │
                         │         └────────────┬────────────┘         │
                         │                      │                      │
                         │                 ┌────▼─────┐                │
                         │                 │ Enrich   │                │
                         │                 │ web_url  │                │
                         │                 └────┬─────┘                │
                         │                      │                      │
                    ┌────▼──────────────────────▼────┐                 │
                    │        Structured Response     │                 │
                    │  { data, metadata, web_url }   │                 │
                    └────────────────────────────────┘                 │
```

### 6.2 Contributor Validation Flow

```
┌─────────┐     ┌─────────────────┐     ┌────────────────┐     ┌──────────────┐
│   LLM   │────▶│  validate_entry │────▶│  Schema        │     │  Live API    │
│ (draft) │     │     Tool        │     │  Validator     │     │  (for diff)  │
└─────────┘     └────────┬────────┘     └───────┬────────┘     └──────────────┘
                         │                      │                      │
                         │  1. Check slug       │                      │
                         │     format           │                      │
                         │                      │                      │
                         │  2. Validate         │                      │
                         │     against schema───┼──────────────────────┤
                         │                      │                      │
                         │              ┌───────▼───────┐              │
                         │              │   Errors?     │              │
                         │              └───────┬───────┘              │
                         │                      │                      │
                         │         ┌────────────┴────────────┐         │
                         │         │                         │         │
                         │    [Yes]▼                    [No] ▼         │
                         │  Return errors           Check slug         │
                         │  + suggestions           stability          │
                         │                               │             │
                         │                          ┌────▼─────┐       │
                         │                          │ Fetch    │       │
                         │                          │ live     │───────┤
                         │                          └────┬─────┘       │
                         │                               │             │
                         │                          ┌────▼─────┐       │
                         │                          │  Diff    │       │
                         │                          │  check   │       │
                         │                          └────┬─────┘       │
                         │                               │             │
                    ┌────▼───────────────────────────────▼────┐        │
                    │        Validation Result               │        │
                    │  { valid, errors, warnings, diff }     │        │
                    └─────────────────────────────────────────┘        │
```

### 6.3 Cache Layer Architecture

```
                    ┌─────────────────────────────────────┐
                    │           Cache Manager             │
                    ├─────────────────────────────────────┤
                    │                                     │
                    │  ┌─────────────┐  ┌─────────────┐  │
                    │  │  Resource   │  │  Document   │  │
                    │  │  Cache      │  │  Index      │  │
                    │  │ (by slug)   │  │  Cache      │  │
                    │  └──────┬──────┘  └──────┬──────┘  │
                    │         │                │         │
                    │         └───────┬────────┘         │
                    │                 │                  │
                    │         ┌───────▼───────┐          │
                    │         │   TTL Check   │          │
                    │         │  (15 minutes) │          │
                    │         └───────┬───────┘          │
                    │                 │                  │
                    │    ┌────────────┴────────────┐     │
                    │    │                         │     │
                    │ [Fresh]                  [Stale]   │
                    │    │                         │     │
                    │    ▼                         ▼     │
                    │  Return                   Refresh  │
                    │  from cache               from API │
                    │                                    │
                    └─────────────────────────────────────┘
                                     │
                    ┌────────────────┼────────────────┐
                    │                │                │
              [Consumer]       [Contributor]    [Meta]
                    │                │                │
               TTL: 15min      TTL: 0 (always     TTL: 1 hour
              (configurable)      fresh)         (documents)
```

---

## 7. Invariant Catalog

### 7.1 Slug Invariants

| Rule | Description | Enforcement |
|------|-------------|-------------|
| **SLUG_FORMAT** | Slugs must match `^[a-z0-9-]+$` | Zod schema validation |
| **SLUG_IMMUTABLE** | Existing slugs cannot be changed | `check_slug` tool flags mutations |
| **SLUG_UNIQUE_PER_TYPE** | Slugs unique within resource type | API returns 409 on collision |
| **SLUG_FROM_NAME** | If missing, generate from name using `kebab-case` | `normalize` tool suggestion |

### 7.2 Schema Invariants

| Rule | Description | Enforcement |
|------|-------------|-------------|
| **REQUIRED_FIELDS** | Each resource type has required fields | Zod `.required()` on specific fields |
| **NUMERIC_RANGES** | Numbers within valid ranges (e.g., spell level 0-9) | Zod `.min()/.max()` constraints |
| **ENUM_VALUES** | Enums match allowed values | Zod `.enum()` definitions |
| **REFERENCE_INTEGRITY** | `document__slug` must be valid | Checked against `list_documents` |

### 7.3 Operational Invariants

| Rule | Description | Enforcement |
|------|-------------|-------------|
| **BATCH_LIMIT** | Max 50 items per batch operation | Schema validation on array length |
| **SEARCH_LIMIT** | Max 100 results per search | Clamp `limit` parameter |
| **RATE_LIMIT** | Respect Open5e API rate limits | Client-side throttling |
| **NO_DESTRUCTIVE** | Never delete or overwrite without explicit flag | Contributor tools are read-only by default |

### 7.4 Invariant Enforcement Code

```typescript
// src/utils/invariants.ts

import { z } from 'zod';

/**
 * Enforce slug format invariant
 */
export function validateSlugFormat(slug: string): void {
  const result = SlugSchema.safeParse(slug);
  if (!result.success) {
    throw new InvariantViolationError('SLUG_FORMAT', result.error.message);
  }
}

/**
 * Enforce slug immutability invariant
 */
export function checkSlugMutation(original: string, current: string): boolean {
  if (original && original !== current) {
    return true; // Mutation detected
  }
  return false;
}

/**
 * Enforce batch limit invariant
 */
export function enforceBatchLimit<T>(items: T[], limit: number = 50): T[] {
  if (items.length > limit) {
    throw new InvariantViolationError(
      'BATCH_LIMIT',
      `Batch size ${items.length} exceeds maximum ${limit}`
    );
  }
  return items;
}

/**
 * Custom error for invariant violations
 */
export class InvariantViolationError extends Error {
  constructor(
    public readonly invariant: string,
    message: string
  ) {
    super(`Invariant ${invariant} violated: ${message}`);
    this.name = 'InvariantViolationError';
  }
}
```

---

## 8. Error Taxonomy

### 8.1 Error Categories

```typescript
// src/utils/errors.ts

export enum ErrorCategory {
  API = 'api',
  VALIDATION = 'validation',
  CONTRIBUTOR = 'contributor',
  CACHE = 'cache',
  INTERNAL = 'internal'
}

export interface Open5eError {
  category: ErrorCategory;
  code: string;
  message: string;
  details?: Record<string, unknown>;
  recoverable: boolean;
  suggestion?: string;
}
```

### 8.2 API Errors

| Code | HTTP Status | Message | Recoverable | Suggestion |
|------|-------------|---------|-------------|------------|
| `API_NOT_FOUND` | 404 | Resource not found | Yes | "Check slug spelling or try search" |
| `API_RATE_LIMITED` | 429 | Rate limit exceeded | Yes | "Wait and retry in {seconds}s" |
| `API_SERVER_ERROR` | 500-599 | Open5e API unavailable | Yes | "Try again later or use cached data" |
| `API_TIMEOUT` | - | Request timed out | Yes | "Increase timeout or reduce batch size" |
| `API_INVALID_RESPONSE` | - | Unexpected response format | No | "Report issue to Open5e" |

### 8.3 Validation Errors

| Code | Message | Recoverable | Suggestion |
|------|---------|-------------|------------|
| `INVALID_SLUG_FORMAT` | Slug contains invalid characters | Yes | "Use lowercase letters, numbers, hyphens only" |
| `MISSING_REQUIRED_FIELD` | Required field {field} is missing | Yes | "Add the required field" |
| `INVALID_FIELD_TYPE` | Field {field} has wrong type | Yes | "Expected {expected}, got {actual}" |
| `OUT_OF_RANGE` | Value {value} outside range [{min}, {max}] | Yes | "Use a value between {min} and {max}" |
| `INVALID_ENUM_VALUE` | Value {value} not in allowed values | Yes | "Allowed values: {values}" |
| `INVALID_DOCUMENT_SLUG` | Document {slug} not recognized | Yes | "Available documents: {list}" |

### 8.4 Contributor Errors

| Code | Message | Recoverable | Suggestion |
|------|---------|-------------|------------|
| `SLUG_MUTATION_DETECTED` | Slug changed from {original} to {new} | No | "Keep original slug or create new entry" |
| `SLUG_COLLISION` | Slug {slug} already exists in {document} | Yes | "Use a different slug or specify document" |
| `DIFF_TOO_LARGE` | Changes exceed safe diff threshold | Yes | "Break into smaller changes" |
| `APPROVAL_TEST_BREAKING` | Changes would break approval tests | Yes | "Review approval test implications" |

### 8.5 Error Response Format

```typescript
interface ErrorResponse {
  isError: true;
  error: Open5eError;
  content: [{
    type: 'text';
    text: string;  // Human-readable error message
  }];
}

// Example error response
{
  isError: true,
  error: {
    category: 'validation',
    code: 'MISSING_REQUIRED_FIELD',
    message: "Required field 'school' is missing",
    details: {
      path: 'school',
      resource_type: 'spells'
    },
    recoverable: true,
    suggestion: "Add the 'school' field with one of: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation"
  },
  content: [{
    type: 'text',
    text: "Validation Error: Required field 'school' is missing. Add the 'school' field with one of: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation"
  }]
}
```

---

## 9. Caching Strategy

### 9.1 Cache Tiers

| Tier | Scope | TTL | Invalidation |
|------|-------|-----|--------------|
| **Document Index** | List of available source books | 1 hour | Manual refresh |
| **Resource Index** | List of slugs per resource type | 15 minutes | On API version change |
| **Resource Data** | Full resource by slug | 15 minutes | On explicit refresh |
| **Search Results** | Query results | 5 minutes | Query-based key |

### 9.2 Cache Keys

```typescript
// Cache key patterns
const CACHE_KEYS = {
  documents: 'documents:index',
  resourceIndex: (type: ResourceType) => `index:${type}`,
  resource: (type: ResourceType, slug: string) => `resource:${type}:${slug}`,
  search: (type: ResourceType, query: string, filters: string) =>
    `search:${type}:${query}:${filters}`
};
```

### 9.3 Mode-Specific Caching

```typescript
// Consumer mode: Use cache aggressively
async function consumerGet(type: ResourceType, slug: string) {
  const cached = await cache.get(CACHE_KEYS.resource(type, slug));
  if (cached && !isStale(cached, TTL.RESOURCE)) {
    return { ...cached.data, _cached: true };
  }
  const fresh = await api.fetch(type, slug);
  await cache.set(CACHE_KEYS.resource(type, slug), fresh);
  return fresh;
}

// Contributor mode: Always fetch fresh
async function contributorGet(type: ResourceType, slug: string) {
  // Bypass cache for contributor operations
  return api.fetch(type, slug);
}
```

### 9.4 Cache Implementation

```typescript
// src/cache/store.ts

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

export class CacheStore {
  private store = new Map<string, CacheEntry<unknown>>();

  async get<T>(key: string): Promise<CacheEntry<T> | null> {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async set<T>(key: string, data: T, ttlMs: number = 900000): Promise<void> {
    const now = Date.now();
    this.store.set(key, {
      data,
      timestamp: now,
      expiresAt: now + ttlMs
    });
  }

  async invalidate(pattern: string): Promise<number> {
    const regex = new RegExp(pattern.replace('*', '.*'));
    let count = 0;
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
        count++;
      }
    }
    return count;
  }

  getStats(): { entries: number; sizeBytes: number } {
    return {
      entries: this.store.size,
      sizeBytes: JSON.stringify([...this.store.values()]).length
    };
  }
}
```

---

## 10. Integration Points

### 10.1 rpg-mcp Integration

The Open5e MCP complements `mnehmos.rpg.mcp` by providing official D&D 5e data:

```typescript
// In rpg-mcp: Replace hardcoded creature presets with Open5e lookups

// Before (hardcoded)
const goblin = { name: 'Goblin', hp: 7, ac: 15, ... };

// After (Open5e integration)
const goblin = await open5e.get('monsters', 'goblin');
```

**Integration patterns:**
- Monster stat blocks from Open5e → rpg-mcp combat encounters
- Spell data from Open5e → rpg-mcp spellcasting system
- Item data from Open5e → rpg-mcp inventory management

### 10.2 Quest Keeper AI Integration

```typescript
// Contributor workflow in Quest Keeper frontend
interface ContributorPanel {
  // Show data gaps discovered during gameplay
  onDataGapFound(resourceType: ResourceType, missingSlug: string): void;

  // Validate user-submitted content
  onContentSubmit(draft: Record<string, unknown>): Promise<ValidationResult>;

  // Generate PR from validated content
  onPrGenerate(validated: Record<string, unknown>): Promise<PrJsonResult>;
}
```

### 10.3 Agent Synch Integration

```typescript
// Use Agent Synch for context persistence
import { emit_context_event, file_to_cabinet } from 'mnehmos.synch.mcp';

// After successful Open5e query
await emit_context_event({
  project_id: 'quest-keeper-session',
  event_type: 'checkpoint',
  summary: 'Fetched 15 monsters for encounter',
  metadata: { monster_slugs: ['goblin', 'orc', 'ogre', ...] }
});

// Index frequently used resources
await file_to_cabinet({
  project_id: 'open5e-cache',
  file_path: 'monsters/srd-2014/adult-red-dragon.json',
  tags: ['monster', 'dragon', 'cr17', 'srd']
});
```

### 10.4 Ecosystem Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Mnehmos Ecosystem                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────────────────┐│
│  │ Quest Keeper │────▶│ Open5e MCP   │────▶│ Agent Synch              ││
│  │   Frontend   │     │ (this server)│     │ (context persistence)    ││
│  └──────────────┘     └──────┬───────┘     └──────────────────────────┘│
│                              │                                          │
│                              │                                          │
│                              ▼                                          │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────────────────┐│
│  │   rpg-mcp    │◀───▶│ Combat/Spell │     │ Index Foundry            ││
│  │ (game logic) │     │    Data      │     │ (RAG for custom content) ││
│  └──────────────┘     └──────────────┘     └──────────────────────────┘│
│                                                                         │
│                       ┌──────────────┐                                  │
│                       │  open5e-api  │                                  │
│                       │  (GitHub)    │                                  │
│                       │              │                                  │
│                       │ ┌──────────┐ │                                  │
│                       │ │ PRs from │ │                                  │
│                       │ │Open5e MCP│ │                                  │
│                       │ └──────────┘ │                                  │
│                       └──────────────┘                                  │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 11. TDD Test Structure

### 11.1 Test Directory Layout

```
tests/
├── schema/
│   ├── spell.test.ts            # Spell schema validation
│   ├── monster.test.ts          # Monster schema validation
│   ├── class.test.ts            # Class schema validation
│   └── common.test.ts           # Common types validation
├── api/
│   ├── consumer/
│   │   ├── search.test.ts       # Search tool tests
│   │   ├── get.test.ts          # Get tool tests
│   │   ├── list.test.ts         # List tool tests
│   │   └── batch.test.ts        # Batch operation tests
│   └── contributor/
│       ├── validate.test.ts     # Validation tool tests
│       ├── diff.test.ts         # Diff tool tests
│       ├── slug.test.ts         # Slug stability tests
│       └── normalize.test.ts    # Normalization tests
├── cache/
│   └── store.test.ts            # Cache behavior tests
├── integration/
│   ├── mcp-protocol.test.ts     # Full MCP protocol tests
│   ├── api-client.test.ts       # Open5e API integration tests
│   └── web-urls.test.ts         # Frontend URL generation tests
└── fixtures/
    ├── spells/
    │   ├── fireball.json
    │   └── cure-wounds.json
    ├── monsters/
    │   ├── goblin.json
    │   └── adult-red-dragon.json
    └── invalid/
        ├── missing-slug.json
        └── bad-spell-level.json
```

### 11.2 Test Patterns

#### Schema Tests (RED → GREEN → BLUE)

```typescript
// tests/schema/spell.test.ts

import { describe, it, expect } from 'vitest';
import { SpellSchema, NewSpellSchema } from '../../src/schema/spell.js';

describe('SpellSchema', () => {
  describe('RED: Define expected behavior', () => {
    it('should reject spell with level > 9', () => {
      const invalidSpell = {
        slug: 'overpowered-spell',
        name: 'Overpowered Spell',
        level: 15,  // Invalid
        school: 'Evocation',
        desc: 'Too powerful',
        // ... other required fields
      };

      const result = SpellSchema.safeParse(invalidSpell);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toContain('level');
    });

    it('should reject spell with invalid school', () => {
      const invalidSpell = {
        slug: 'weird-spell',
        name: 'Weird Spell',
        level: 1,
        school: 'Chromancy',  // Invalid
        desc: 'Strange magic',
      };

      const result = SpellSchema.safeParse(invalidSpell);
      expect(result.success).toBe(false);
    });
  });

  describe('GREEN: Valid spells pass', () => {
    it('should accept valid SRD fireball', async () => {
      const fireball = await import('../fixtures/spells/fireball.json');
      const result = SpellSchema.safeParse(fireball);
      expect(result.success).toBe(true);
    });

    it('should accept cantrip (level 0)', () => {
      const cantrip = {
        slug: 'fire-bolt',
        name: 'Fire Bolt',
        level: 0,
        school: 'Evocation',
        desc: 'A mote of fire...',
        // ... other fields
      };

      const result = SpellSchema.safeParse(cantrip);
      expect(result.success).toBe(true);
    });
  });
});
```

#### API Tool Tests

```typescript
// tests/api/consumer/get.test.ts

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { handleGet } from '../../../src/api/consumer/get.js';
import { apiClient } from '../../../src/api/client.js';

// Mock the API client
vi.mock('../../../src/api/client.js');

describe('get tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return resource with web_url', async () => {
    // Arrange
    vi.mocked(apiClient.fetch).mockResolvedValue({
      slug: 'fireball',
      name: 'Fireball',
      level: 3,
      document__slug: 'srd-2014'
    });

    // Act
    const result = await handleGet({
      resource_type: 'spells',
      slug: 'fireball'
    });

    // Assert
    expect(result.data.slug).toBe('fireball');
    expect(result.metadata.web_url).toBe('https://open5e.com/spells/fireball');
    expect(result.metadata.api_url).toBe('https://api.open5e.com/v2/spells/fireball/');
  });

  it('should return 404 error for non-existent resource', async () => {
    // Arrange
    vi.mocked(apiClient.fetch).mockRejectedValue({
      response: { status: 404 }
    });

    // Act
    const result = await handleGet({
      resource_type: 'spells',
      slug: 'nonexistent'
    });

    // Assert
    expect(result.isError).toBe(true);
    expect(result.error.code).toBe('API_NOT_FOUND');
  });
});
```

#### Contributor Tool Tests

```typescript
// tests/api/contributor/slug.test.ts

import { describe, it, expect } from 'vitest';
import { handleCheckSlug } from '../../../src/api/contributor/slug.js';

describe('check_slug tool', () => {
  describe('slug mutation detection', () => {
    it('should detect slug mutation when original differs', async () => {
      const result = await handleCheckSlug({
        resource_type: 'monsters',
        slug: 'red-dragon-adult',           // New
        original_slug: 'adult-red-dragon'   // Original
      });

      expect(result.is_mutation).toBe(true);
      expect(result.suggestions).toContain(
        expect.stringMatching(/WARNING.*Changing slugs breaks/)
      );
    });

    it('should not flag mutation when slugs match', async () => {
      const result = await handleCheckSlug({
        resource_type: 'monsters',
        slug: 'adult-red-dragon',
        original_slug: 'adult-red-dragon'
      });

      expect(result.is_mutation).toBe(false);
    });
  });

  describe('collision detection', () => {
    it('should detect same-document collision', async () => {
      // Goblin exists in SRD
      const result = await handleCheckSlug({
        resource_type: 'monsters',
        slug: 'goblin',
        document_slug: 'srd-2014'
      });

      expect(result.exists).toBe(true);
      expect(result.collision_risk).toBe('same_document');
    });
  });
});
```

### 11.3 Integration Test Example

```typescript
// tests/integration/mcp-protocol.test.ts

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

describe('MCP Protocol Integration', () => {
  let client: Client;

  beforeAll(async () => {
    // Start the MCP server
    const transport = new StdioClientTransport({
      command: 'node',
      args: ['dist/index.js']
    });
    client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);
  });

  afterAll(async () => {
    await client.close();
  });

  it('should list all tools', async () => {
    const tools = await client.listTools();

    expect(tools.tools).toContainEqual(
      expect.objectContaining({ name: 'search' })
    );
    expect(tools.tools).toContainEqual(
      expect.objectContaining({ name: 'get' })
    );
    expect(tools.tools).toContainEqual(
      expect.objectContaining({ name: 'validate_entry' })
    );
  });

  it('should execute search tool', async () => {
    const result = await client.callTool({
      name: 'search',
      arguments: {
        query: 'fireball',
        resource_type: 'spells',
        limit: 1
      }
    });

    expect(result.content[0].type).toBe('text');
    const data = JSON.parse(result.content[0].text);
    expect(data.results[0].slug).toBe('fireball');
    expect(data.results[0].web_url).toBe('https://open5e.com/spells/fireball');
  });
});
```

### 11.4 TDD Workflow

```
1. RED: Write failing test defining expected behavior
   └─ Clearly define what the tool should do
   └─ Test covers happy path AND edge cases
   └─ Run test, confirm it fails

2. GREEN: Minimal code to pass
   └─ Implement just enough to pass the test
   └─ No premature optimization
   └─ No extra features

3. BLUE: Refactor while green
   └─ Extract common patterns
   └─ Improve naming
   └─ Tests still pass

4. COMMIT: Git Pulse
   └─ git add . && git commit -m "feat(tool): description"
   └─ Do NOT ask permission for local commits

5. REPEAT
```

---

## 12. MVP Scope (v0.1)

### What Ships First

| Tool | Category | Priority | Status |
|------|----------|----------|--------|
| `search` | consumer | P0 | Planned |
| `get` | consumer | P0 | Planned |
| `list_documents` | meta | P0 | Planned |
| `validate_entry` | contributor | P0 | Planned |
| `diff` | contributor | P1 | Planned |

### MVP Features

- [x] Query spells, monsters from Open5e API
- [x] Frontend web URLs in all responses
- [x] Basic schema validation for spells and monsters
- [x] In-memory cache with 15-minute TTL
- [x] Error handling with structured responses
- [x] Health check endpoint

### Out of Scope for v0.1

- Batch operations (v0.2)
- All resource types beyond spells/monsters (v0.2)
- PR generation tools (v0.2)
- Persistent cache (v0.3)
- Local Open5e server orchestration (v0.3)

### MVP Test Coverage

```
Coverage Target: 80%+

tests/schema/
  - spell.test.ts (100%)
  - monster.test.ts (100%)
  - common.test.ts (100%)

tests/api/consumer/
  - search.test.ts (80%)
  - get.test.ts (80%)

tests/api/contributor/
  - validate.test.ts (80%)
  - diff.test.ts (60%)

tests/integration/
  - mcp-protocol.test.ts (70%)
```

---

## 13. Future Scope (v0.2+)

### v0.2: Batch Operations & Full Resource Types

- [ ] `batch_get` tool
- [ ] `batch_search` tool
- [ ] All resource types (classes, races, items, feats, backgrounds)
- [ ] `check_slug` tool
- [ ] `normalize` tool

### v0.3: Contributor Workflow

- [ ] `generate_pr_json` tool
- [ ] Local Open5e server orchestration (`quicksetup`, `runserver`, `pytest`)
- [ ] GitHub PR submission via API
- [ ] Persistent SQLite cache

### v0.4: Advanced Features

- [ ] Multi-document batch operations
- [ ] OpenAPI schema generation from tool definitions
- [ ] Integration with open5e-api AGENTS.md workflow
- [ ] Vector search for semantic queries (via Index Foundry)

---

## Appendix A: Known Open5e API Quirks

1. **Mixed v1/v2 endpoints**: Some resources on v1, others on v2. Check endpoint map.
2. **Slug format varies**: Some use underscores (legacy), prefer hyphens.
3. **Document slug inconsistency**: `5esrd` (old) vs `srd-2014` (new).
4. **Nested document refs**: `document__slug` vs `document.slug` depending on endpoint.
5. **Pagination**: Uses `?page=N` not `?offset=N` in some endpoints.

## Appendix B: Reference Links

| Resource | URL |
|----------|-----|
| Open5e API | https://api.open5e.com |
| Open5e Site | https://open5e.com |
| API Docs (Swagger) | https://api.open5e.com/schema/swagger-ui/ |
| GitHub Repo | https://github.com/open5e/open5e-api |
| @sturlen/open5e-ts | https://www.npmjs.com/package/@sturlen/open5e-ts |
| Discord | https://discord.gg/9RNE2rY |

---

*Document generated for mnehmos.open5e.mcp v0.1.0*
