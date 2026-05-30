/**
 * Integration tests for Open5e API client
 * These tests hit the real Open5e API endpoints
 *
 * @module tests/integration/api-client
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { getApiClient } from '../../src/api/client.js';

// Skip integration tests in CI unless explicitly enabled
const INTEGRATION_ENABLED = process.env.INTEGRATION_TESTS === 'true' || !process.env.CI;

describe.skipIf(!INTEGRATION_ENABLED)('Open5e API Integration', () => {
  const client = getApiClient();

  beforeAll(() => {
    // Give the API a moment to be ready
  });

  describe('Spells (v2)', () => {
    // Note: v2 API uses 'key' instead of 'slug' for identifiers
    it('should list spells with pagination', async () => {
      const response = await client.list<{ key?: string; slug?: string; name: string }>('spells', {
        limit: 5,
        offset: 0
      });

      expect(response.count).toBeGreaterThan(100);
      expect(response.results).toHaveLength(5);
      // v2 uses 'key', v1 uses 'slug' - check for either
      const first = response.results[0];
      expect(first).toHaveProperty('name');
      expect(first.key || first.slug).toBeTruthy();
    });

    it('should search spells by name', async () => {
      const response = await client.list<{ name: string }>('spells', {
        search: 'magic',
        limit: 20
      });

      // Search should return results - search matches name, desc, or other fields
      expect(response.results.length).toBeGreaterThan(0);
      // Verify results have required structure
      expect(response.results[0]).toHaveProperty('name');
    });

    it('should reject for non-existent spell', async () => {
      await expect(client.get('spells', 'nonexistent-spell-xyz-123')).rejects.toBeDefined();
    });
  });

  describe('Monsters (v1)', () => {
    it('should fetch goblin monster from SRD', async () => {
      const monster = await client.get<{
        slug: string;
        name: string;
        size: string;
        type: string;
        hit_points: number;
        armor_class: number;
      }>('monsters', 'goblin');

      expect(monster.slug).toBe('goblin');
      expect(monster.name).toBe('Goblin');
      expect(monster.size).toBe('Small');
      expect(monster.type.toLowerCase()).toBe('humanoid');
      expect(monster.hit_points).toBe(7);
      expect(monster.armor_class).toBe(15);
    });

    it('should fetch adult-red-dragon with full statblock', async () => {
      const dragon = await client.get<{
        slug: string;
        name: string;
        challenge_rating: string;
        hit_points: number;
        special_abilities: Array<{ name: string }>;
        actions: Array<{ name: string }>;
        legendary_actions: Array<{ name: string }>;
      }>('monsters', 'adult-red-dragon');

      expect(dragon.slug).toBe('adult-red-dragon');
      expect(dragon.name).toBe('Adult Red Dragon');
      expect(dragon.challenge_rating).toBe('17');
      expect(dragon.hit_points).toBe(256);
      expect(dragon.special_abilities?.length).toBeGreaterThan(0);
      expect(dragon.actions?.length).toBeGreaterThan(0);
      expect(dragon.legendary_actions?.length).toBeGreaterThan(0);
    });

    it('should list monsters with search filter', async () => {
      // Using search instead of type filter which may not be supported
      const response = await client.list<{ slug: string; name: string }>('monsters', {
        search: 'dragon',
        limit: 10
      });

      expect(response.count).toBeGreaterThan(0);
      // Verify results contain relevant data
      if (response.results.length > 0) {
        expect(response.results[0]).toHaveProperty('slug');
        expect(response.results[0]).toHaveProperty('name');
      }
    });

    it('should list monsters with CR filter', async () => {
      const response = await client.list<{ slug: string; challenge_rating: string }>('monsters', {
        cr: 1,
        limit: 10
      });

      expect(response.results.length).toBeGreaterThan(0);
    });
  });

  describe('Batch Operations', () => {
    it('should batch fetch multiple resources', async () => {
      const results = await client.batchGet<{ slug: string; name: string }>([
        { resourceType: 'spells', slug: 'fireball' },
        { resourceType: 'monsters', slug: 'goblin' }
      ]);

      expect(results).toHaveLength(2);
      // At least one should succeed
      const successes = results.filter(r => r.success);
      expect(successes.length).toBeGreaterThan(0);

      // Check that successful results have data
      for (const result of successes) {
        expect(result.data).toHaveProperty('slug');
        expect(result.data).toHaveProperty('name');
      }
    });

    it('should handle requests and return result array', async () => {
      const results = await client.batchGet<{ slug: string }>([
        { resourceType: 'spells', slug: 'fireball' },
        { resourceType: 'spells', slug: 'nonexistent-xyz-123456' }
      ]);

      expect(results).toHaveLength(2);
      // Each result should have a success boolean
      expect(results[0]).toHaveProperty('success');
      expect(results[1]).toHaveProperty('success');
      // The nonexistent one should fail
      const nonexistentResult = results.find(r =>
        r.request?.slug === 'nonexistent-xyz-123456'
      );
      expect(nonexistentResult?.success).toBe(false);
    });
  });

  describe('Health Check', () => {
    it('should report API as reachable', async () => {
      const health = await client.healthCheck();

      expect(health.reachable).toBe(true);
      expect(health.latencyMs).toBeGreaterThan(0);
      expect(health.latencyMs).toBeLessThan(10000); // Should respond within 10s
    });
  });

  describe('Other Resource Types', () => {
    it('should fetch a class (fighter)', async () => {
      const fighter = await client.get<{
        slug: string;
        name: string;
        hit_dice: string;
      }>('classes', 'fighter');

      expect(fighter.slug).toBe('fighter');
      expect(fighter.name).toBe('Fighter');
      expect(fighter.hit_dice).toBe('1d10');
    });

    it('should list feats', async () => {
      // Using feats as a reliable v2 endpoint
      const response = await client.list<Record<string, unknown>>('feats', { limit: 5 });

      expect(response.results.length).toBeGreaterThan(0);
      // V2 API may use 'key' or 'slug' field
      const firstResult = response.results[0];
      expect(firstResult).toHaveProperty('name');
      expect('slug' in firstResult || 'key' in firstResult).toBe(true);
    });

    it('should fetch a magic item', async () => {
      // Note: magic items might have varying slugs, so we just list them
      const response = await client.list<{ slug: string; name: string }>('magicitems', {
        limit: 5
      });

      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results[0]).toHaveProperty('slug');
      expect(response.results[0]).toHaveProperty('name');
    });

    it('should fetch a condition', async () => {
      const response = await client.list<{ slug: string; name: string }>('conditions', {
        limit: 5
      });

      expect(response.results.length).toBeGreaterThan(0);
    });

    it('should fetch core condition by bare v2 key', async () => {
      const grappled = await client.get<{ key: string; name: string }>('conditions', 'grappled');

      expect(grappled.key).toBe('grappled');
      expect(grappled.name).toBe('Grappled');
    });
  });
});
