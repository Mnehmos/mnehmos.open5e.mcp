# CLAUDE.md - mnehmos.open5e.mcp

> Agent instructions for working on this project.

@README.md
@PROJECT_KNOWLEDGE.md

## Project Identity

| Property | Value |
|----------|-------|
| **Name** | mnehmos.open5e.mcp |
| **Type** | MCP Server |
| **Purpose** | Query Open5e API + Contributor workflows |
| **Key Feature** | Every response includes frontend `web_url` |

---

## OODA Loop

### Observe
- Read the full task before acting
- Check `package.json` for dependencies
- Run `npm test` to see current test status
- Check `docs/PRD.md` for detailed specifications

### Orient
- Understand dual-mode architecture: Consumer + Contributor
- All responses must include `web_url` for frontend linking
- Schemas in `src/schema/` define validation rules
- Cache layer in `src/cache/` reduces API load

### Decide
- Follow TDD: RED → GREEN → BLUE cycle
- Prefer surgical edits over rewrites
- Batch operations need both single and batch variants
- Contributor tools must never mutate slugs without warning

### Act
- One task at a time
- Validate with tests before moving on
- Commit after each green test (Git Pulse)

---

## TDD Discipline

**RED**: Write failing test defining expected behavior
```typescript
it('should return web_url for spell', async () => {
  const result = await handleGet({ resource_type: 'spells', slug: 'fireball' });
  expect(result.metadata.web_url).toBe('https://open5e.com/spells/fireball');
});
```

**GREEN**: Minimal code to pass
```typescript
return {
  data: enrichWithWebUrl(data, resourceType),
  metadata: { web_url: buildWebUrl(resourceType, slug) }
};
```

**BLUE**: Refactor while green
- Extract common patterns
- Improve naming
- Keep tests passing

**COMMIT**: `git add . && git commit -m "feat(consumer): add web_url to get response"`

---

## Key Invariants

| Rule | Enforcement |
|------|-------------|
| Slug format: `^[a-z0-9-]+$` | Zod schema validation |
| Slug immutability | `check_slug` warns on mutations |
| Batch limit: 50 | Schema validation |
| Search limit: 100 | Clamped in handler |
| Frontend URLs | Always enriched before return |

---

## File Map

| Path | Purpose |
|------|---------|
| `src/index.ts` | MCP server, tool registration |
| `src/schema/*.ts` | Zod validation schemas |
| `src/api/client.ts` | Open5e API HTTP client |
| `src/api/urls.ts` | URL building (API + frontend) |
| `src/cache/store.ts` | In-memory TTL cache |
| `docs/PRD.md` | Detailed specifications |

---

## Commands

```bash
# Build
npm run build

# Test
npm test

# Test with coverage
npm run test:coverage

# Type check
npm run typecheck
```

---

## Common Tasks

### Adding a new resource type

1. Create `src/schema/{resource}.ts` with Zod schema
2. Export from `src/schema/index.ts`
3. Add to `ResourceTypeSchema` enum in `common.ts`
4. Add URL pattern in `src/api/urls.ts`
5. Add API version in `urls.ts` `API_VERSIONS`
6. Write tests in `tests/schema/{resource}.test.ts`
7. Commit: `feat(schema): add {resource} validation`

### Adding a new tool

1. Add to `ListToolsRequestSchema` handler in `index.ts`
2. Implement handler method
3. Add to `CallToolRequestSchema` switch
4. Write tests in `tests/api/`
5. Update `docs/PRD.md` tool inventory
6. Commit: `feat(tools): add {tool_name}`

### Fixing a validation bug

1. Write failing test that demonstrates bug
2. Fix schema in `src/schema/*.ts`
3. Verify test passes
4. Commit: `fix(schema): correct {field} validation`

---

## Integration Context

This server integrates with:

- **mnehmos.rpg.mcp**: Provides official 5e data for game logic
- **Quest Keeper AI**: Surface contributor workflows
- **Agent Synch**: Persist frequently accessed resources

When modifying:
- Ensure response format remains compatible
- `web_url` is always included
- Batch operations follow standard summary format

---

## Scope Rules

- Stay within assigned files
- No unrelated modifications
- Escalate ambiguous requirements
- Test before committing
- Every commit must be atomic and complete
