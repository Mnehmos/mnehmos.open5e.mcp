# PROJECT_KNOWLEDGE.md - mnehmos.open5e.mcp

## Quick Reference

| Property | Value |
|----------|-------|
| **Repository** | `mnehmos.open5e.mcp` |
| **Type** | MCP Server |
| **Language** | TypeScript (ESM) |
| **Node Version** | 18+ |
| **Status** | v0.1.0 (MVP) |
| **Upstream API** | https://api.open5e.com |
| **Frontend** | https://open5e.com |

---

## Overview

An MCP server that provides dual-mode access to D&D 5e game data:

1. **Consumer Mode**: Query the Open5e public API for spells, monsters, classes, races, items, and more. Every response includes frontend web URLs for human reference.

2. **Contributor Mode**: LLM-centric workflow for contributing to the open5e-api repository. Validates entries against schemas, checks slug stability, and generates diffs for PR preparation.

---

## Architecture

### Component Table

| Component | Location | Purpose |
|-----------|----------|---------|
| MCP Server | `src/index.ts` | Tool registration, request routing |
| Schemas | `src/schema/*.ts` | Zod validation for all resource types |
| API Client | `src/api/client.ts` | HTTP client with rate limiting |
| URL Builder | `src/api/urls.ts` | API and frontend URL construction |
| Cache | `src/cache/store.ts` | In-memory TTL cache |

### Data Flow

```
┌─────────┐     ┌─────────────┐     ┌───────────┐     ┌──────────────┐
│   LLM   │────▶│  MCP Server │────▶│   Cache   │────▶│  Open5e API  │
│         │     │             │     │           │     │              │
└─────────┘     └──────┬──────┘     └───────────┘     └──────────────┘
                       │
                       ▼
              ┌────────────────┐
              │  Enriched      │
              │  Response      │
              │  + web_url     │
              └────────────────┘
```

### API Version Mapping

Open5e is migrating from v1 to v2. Current mapping:

| Resource | API Version |
|----------|-------------|
| spells | v2 |
| monsters | v1 |
| classes | v1 |
| races | v2 |
| feats | v2 |
| backgrounds | v2 |
| conditions | v2 |
| weapons | v2 |
| armor | v2 |
| magicitems | v1 |
| sections | v1 |

---

## API Surface

### Consumer Tools

#### `search`
Search across resources with filters.

```typescript
interface SearchArgs {
  query: string;                // Required: search text
  resource_type?: ResourceType; // Optional: filter by type
  document_slug?: string;       // Optional: filter by source book
  limit?: number;               // Max 100, default 20
  offset?: number;              // Pagination offset
}
```

#### `get`
Get a single resource by slug.

```typescript
interface GetArgs {
  resource_type: ResourceType;  // Required
  slug: string;                 // Required: e.g., "fireball"
}

// Response includes:
{
  data: { ... },
  metadata: {
    web_url: "https://open5e.com/spells/fireball"
  }
}
```

#### `list`
List resources with type-specific filters.

```typescript
interface ListArgs {
  resource_type: ResourceType;  // Required
  document_slug?: string;
  // Spell filters:
  level?: number;               // 0-9
  school?: string;              // Evocation, Conjuration, etc.
  // Monster filters:
  cr?: number;                  // Challenge rating
  type?: string;                // beast, dragon, etc.
  limit?: number;
  offset?: number;
}
```

#### `batch_get`
Fetch multiple resources in one call.

```typescript
interface BatchGetArgs {
  requests: Array<{
    resource_type: ResourceType;
    slug: string;
  }>;  // Max 50
}

// Returns:
{
  summary: { total, successful, failed, elapsed_ms },
  results: [{ request, success, data?, error?, web_url? }]
}
```

### Contributor Tools

#### `validate_entry`
Validate draft data against schema.

```typescript
interface ValidateEntryArgs {
  resource_type: 'spells' | 'monsters';
  data: Record<string, unknown>;
  strict?: boolean;  // Fail on warnings
}

// Returns:
{
  valid: boolean,
  errors: [{ path, message, code }],
  warnings: [{ path, message }],
  suggestions: string[]
}
```

#### `check_slug`
Verify slug stability and detect collisions.

```typescript
interface CheckSlugArgs {
  resource_type: ResourceType;
  slug: string;
  original_slug?: string;  // Detect mutations
  document_slug?: string;
}

// Returns:
{
  exists: boolean,
  is_mutation: boolean,
  collision_risk: 'none' | 'same_document' | 'other_document',
  existing_entry?: { name, document_slug, web_url },
  suggestions: string[]
}
```

#### `diff`
Compare draft against live API.

```typescript
interface DiffArgs {
  resource_type: ResourceType;
  slug: string;
  draft: Record<string, unknown>;
  ignore_fields?: string[];
}

// Returns:
{
  has_changes: boolean,
  live_exists: boolean,
  changes: [{ path, type, live_value?, draft_value? }],
  summary: string
}
```

### Meta Tools

| Tool | Returns |
|------|---------|
| `list_documents` | All source book slugs with web URLs |
| `list_endpoints` | All API endpoints with versions |
| `health_check` | API reachability, latency, cache stats |

---

## Configuration

### Cache TTL

| Cache Tier | Default TTL | Purpose |
|------------|-------------|---------|
| Document Index | 1 hour | Rarely changes |
| Resource Data | 15 minutes | Individual resources |
| Search Results | 5 minutes | Query results |
| Contributor | 0 (always fresh) | Need accurate diffs |

### API Client

| Setting | Default | Description |
|---------|---------|-------------|
| `timeout` | 10000ms | Request timeout |
| `rateLimitPerSecond` | 10 | Max requests/second |
| `userAgent` | `mnehmos.open5e.mcp/0.1.0` | User-Agent header |

---

## Schema Highlights

### Slug Validation

```typescript
// Pattern: lowercase alphanumeric with hyphens
const SlugSchema = z.string()
  .regex(/^[a-z0-9-]+$/)
  .min(1).max(200);

// Helper to generate from name
function generateSlug(name: string): string {
  return name.toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
}
```

### Spell Schema Key Fields

| Field | Type | Notes |
|-------|------|-------|
| `level` | 0-9 | 0 = cantrip |
| `school` | enum | 8 schools of magic |
| `concentration` | boolean | Required |
| `ritual` | boolean | Required |
| `verbal`, `somatic`, `material` | boolean | Component flags |

### Monster Schema Key Fields

| Field | Type | Notes |
|-------|------|-------|
| `size` | enum | Tiny → Gargantuan |
| `type` | enum | 14 creature types |
| `cr` | number | 0, 0.125, 0.25, 0.5, 1-30 |
| `challenge_rating` | string | "1/8", "1/4", "1/2", "1"-"30" |
| Ability scores | 1-30 | STR, DEX, CON, INT, WIS, CHA |

---

## Frontend URL Patterns

| Resource | URL Pattern |
|----------|-------------|
| Spells | `https://open5e.com/spells/{slug}` |
| Monsters | `https://open5e.com/monsters/{slug}` |
| Classes | `https://open5e.com/classes/{slug}` |
| Races | `https://open5e.com/races/{slug}` |
| Magic Items | `https://open5e.com/magic-items/{slug}` |
| Feats | `https://open5e.com/feats/{slug}` |
| Backgrounds | `https://open5e.com/backgrounds/{slug}` |
| Conditions | `https://open5e.com/conditions/{slug}` |
| Source Books | `https://open5e.com/sources/{slug}` |

---

## Dependencies

### Runtime

| Package | Purpose |
|---------|---------|
| `@modelcontextprotocol/sdk` | MCP protocol implementation |
| `zod` | Runtime schema validation |
| `zod-to-json-schema` | Convert Zod to JSON Schema |

### Development

| Package | Purpose |
|---------|---------|
| `typescript` | Type checking |
| `vitest` | Testing framework |
| `eslint` | Linting |

---

## Integration Points

### mnehmos.rpg.mcp

```typescript
// Replace hardcoded creature presets with Open5e lookups
const monster = await open5e.get('monsters', 'goblin');
```

### Quest Keeper AI

- Surface contributor workflows in frontend
- Show data gaps discovered during gameplay
- Generate PRs from validated content

### Agent Synch

```typescript
// Persist frequently accessed resources
await file_to_cabinet({
  project_id: 'open5e-cache',
  file_path: 'monsters/srd/adult-red-dragon.json',
  tags: ['monster', 'dragon', 'cr17']
});
```

---

## Development Guide

### Setup

```bash
npm install
npm run build
```

### Testing

```bash
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

### TDD Cycle

1. **RED**: Write failing test
2. **GREEN**: Minimal implementation
3. **BLUE**: Refactor
4. **COMMIT**: `git add . && git commit -m "feat(scope): description"`

### File Structure

```
tests/
├── schema/
│   ├── spell.test.ts
│   ├── monster.test.ts
│   └── common.test.ts
├── api/
│   ├── consumer/
│   │   ├── search.test.ts
│   │   ├── get.test.ts
│   │   └── batch.test.ts
│   └── contributor/
│       ├── validate.test.ts
│       └── diff.test.ts
└── integration/
    └── mcp-protocol.test.ts
```

---

## Known Issues & Quirks

### Open5e API

1. **Mixed v1/v2**: Some endpoints on v1, others on v2
2. **Slug inconsistency**: Legacy uses underscores, prefer hyphens
3. **Document slug changes**: `5esrd` (old) vs `srd-2014` (new)
4. **Nested refs**: `document__slug` vs `document.slug` varies

### This Server

1. **MVP limitations**: Only spells/monsters fully validated
2. **No persistent cache**: In-memory only (lost on restart)
3. **No GitHub PR submission**: Manual PR creation required

---

## Maintenance Notes

### Version Compatibility

- Node.js 18+ required (native fetch)
- MCP SDK 1.10+ for stable API

### Adding New Resource Types

1. Create `src/schema/{resource}.ts`
2. Export from `src/schema/index.ts`
3. Add to `ResourceTypeSchema` enum
4. Add URL pattern in `src/api/urls.ts`
5. Add API version mapping
6. Create validator function
7. Write tests

### Updating Cache TTLs

Edit `src/cache/store.ts`:
```typescript
export const TTL = {
  DOCUMENT_INDEX: 60 * 60 * 1000,  // 1 hour
  RESOURCE_DATA: 15 * 60 * 1000,   // 15 minutes
  // ...
};
```

---

## Future Roadmap

### v0.2
- [ ] Batch search operations
- [ ] All resource types validated
- [ ] `normalize` tool for markdown cleanup

### v0.3
- [ ] `generate_pr_json` tool
- [ ] Persistent SQLite cache
- [ ] Local Open5e server orchestration

### v0.4
- [ ] GitHub PR submission via API
- [ ] Vector search via Index Foundry
- [ ] Integration with open5e-api AGENTS.md

---

## Links

| Resource | URL |
|----------|-----|
| Open5e API | https://api.open5e.com |
| Open5e Website | https://open5e.com |
| API Docs (Swagger) | https://api.open5e.com/schema/swagger-ui/ |
| GitHub (open5e-api) | https://github.com/open5e/open5e-api |
| Discord | https://discord.gg/9RNE2rY |
| @sturlen/open5e-ts | https://www.npmjs.com/package/@sturlen/open5e-ts |
