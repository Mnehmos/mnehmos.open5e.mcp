/**
 * Integration tests for MCP protocol compliance
 * Tests the full MCP server tool registration and execution flow
 *
 * @module tests/integration/mcp-protocol
 */

import { describe, it, expect } from 'vitest';

// Skip integration tests in CI unless explicitly enabled
const INTEGRATION_ENABLED = process.env.INTEGRATION_TESTS === 'true' || !process.env.CI;

describe.skipIf(!INTEGRATION_ENABLED)('MCP Protocol Integration', () => {
  describe('Tool Registration', () => {
    it('should export the Open5e server class', async () => {
      const { Open5eServer } = await import('../../src/index.js');
      expect(Open5eServer).toBeDefined();
    });
  });

  describe('Schema Exports', () => {
    it('should export all resource type schemas', async () => {
      const schema = await import('../../src/schema/index.js');

      expect(schema.ResourceTypeSchema).toBeDefined();
      expect(schema.SlugSchema).toBeDefined();
      expect(schema.PaginationParamsSchema).toBeDefined();
      expect(schema.SpellSchema).toBeDefined();
      expect(schema.MonsterSchema).toBeDefined();
    });

    it('should validate resource types correctly', async () => {
      const { ResourceTypeSchema } = await import('../../src/schema/index.js');

      // Valid types
      expect(ResourceTypeSchema.safeParse('spells').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('monsters').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('classes').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('races').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('feats').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('backgrounds').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('conditions').success).toBe(true);
      expect(ResourceTypeSchema.safeParse('magicitems').success).toBe(true);

      // Invalid type
      expect(ResourceTypeSchema.safeParse('invalid').success).toBe(false);
    });

    it('should validate slugs correctly', async () => {
      const { SlugSchema } = await import('../../src/schema/index.js');

      // Valid slugs
      expect(SlugSchema.safeParse('fireball').success).toBe(true);
      expect(SlugSchema.safeParse('adult-red-dragon').success).toBe(true);
      expect(SlugSchema.safeParse('cure-wounds').success).toBe(true);

      // Invalid slugs
      expect(SlugSchema.safeParse('').success).toBe(false);
      expect(SlugSchema.safeParse('Invalid Slug').success).toBe(false);
      expect(SlugSchema.safeParse('UPPERCASE').success).toBe(false);
    });
  });

  describe('API Client Exports', () => {
    it('should export the API client factory', async () => {
      const { getApiClient } = await import('../../src/api/client.js');

      expect(getApiClient).toBeDefined();
      expect(typeof getApiClient).toBe('function');

      const client = getApiClient();
      expect(client).toHaveProperty('get');
      expect(client).toHaveProperty('list');
      expect(client).toHaveProperty('batchGet');
      expect(client).toHaveProperty('healthCheck');
    });

    it('should export URL utilities', async () => {
      const urls = await import('../../src/api/urls.js');

      expect(urls.buildWebUrl).toBeDefined();
      expect(urls.buildApiUrl).toBeDefined();
      expect(urls.enrichWithWebUrl).toBeDefined();
      expect(urls.enrichArrayWithWebUrls).toBeDefined();
      expect(urls.getEndpointInfo).toBeDefined();
    });
  });

  describe('Cache Exports', () => {
    it('should export cache utilities', async () => {
      const cache = await import('../../src/cache/store.js');

      expect(cache.getCache).toBeDefined();
      expect(typeof cache.getCache).toBe('function');
      expect(cache.resetCache).toBeDefined();
      expect(typeof cache.resetCache).toBe('function');
    });

    it('should create a functional cache instance', async () => {
      const { getCache, resetCache } = await import('../../src/cache/store.js');

      const testCache = getCache();

      // Set and get
      testCache.set('test-key', 'test-value');
      expect(testCache.get('test-key')).toBe('test-value');

      // Has
      expect(testCache.has('test-key')).toBe(true);
      expect(testCache.has('nonexistent')).toBe(false);

      // Delete
      testCache.delete('test-key');
      expect(testCache.has('test-key')).toBe(false);

      // Cleanup
      resetCache();
    });
  });

  describe('Contributor Exports', () => {
    it('should export validation functions', async () => {
      const contributor = await import('../../src/contributor/index.js');

      expect(contributor.validateV1Monster).toBeDefined();
      expect(contributor.validateV1Spell).toBeDefined();
      expect(contributor.validateV2Creature).toBeDefined();
      expect(contributor.validateV2Spell).toBeDefined();
      expect(contributor.validateFixture).toBeDefined();
      expect(contributor.detectFormatVersion).toBeDefined();
    });

    it('should export migration functions', async () => {
      const contributor = await import('../../src/contributor/index.js');

      expect(contributor.migrateMonsterV1ToV2).toBeDefined();
      expect(contributor.migrateSpellV1ToV2).toBeDefined();
      expect(contributor.migrateFixtures).toBeDefined();
    });

    it('should export utility functions', async () => {
      const contributor = await import('../../src/contributor/index.js');

      expect(contributor.generateSlug).toBeDefined();
      expect(contributor.generateV2Key).toBeDefined();
      expect(contributor.crToDecimal).toBeDefined();
      expect(contributor.normalizeSize).toBeDefined();
    });

    it('should generate slugs correctly', async () => {
      const { generateSlug } = await import('../../src/contributor/index.js');

      expect(generateSlug('Fireball')).toBe('fireball');
      expect(generateSlug('Adult Red Dragon')).toBe('adult-red-dragon');
      expect(generateSlug("Tasha's Hideous Laughter")).toBe('tashas-hideous-laughter');
      expect(generateSlug('Cure Wounds')).toBe('cure-wounds');
    });
  });

  describe('Normalize Exports', () => {
    it('should export normalization functions', async () => {
      const normalize = await import('../../src/normalize.js');

      expect(normalize.normalizeResource).toBeDefined();
      expect(normalize.chunkMonster).toBeDefined();
      expect(normalize.chunkSpell).toBeDefined();
    });

    it('should chunk monster data for RAG', async () => {
      const { chunkMonster } = await import('../../src/normalize.js');

      const monster = {
        slug: 'test-goblin',
        name: 'Test Goblin',
        desc: 'A small humanoid creature.',
        type: 'humanoid',
        size: 'Small',
        hit_points: 7,
        armor_class: 15
      };

      const chunks = chunkMonster(monster, 'open5e://monsters/test-goblin');
      expect(Array.isArray(chunks)).toBe(true);
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toHaveProperty('chunk_id');
      expect(chunks[0]).toHaveProperty('content');
    });
  });
});
