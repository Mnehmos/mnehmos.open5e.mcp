/**
 * Integration tests for frontend URL generation and enrichment
 * Verifies that web URLs are correctly generated and match Open5e website structure
 *
 * @module tests/integration/web-urls
 */

import { describe, it, expect } from 'vitest';
import {
  buildWebUrl,
  enrichWithWebUrl,
  enrichArrayWithWebUrls,
  getEndpointInfo
} from '../../src/api/urls.js';
import type { ResourceType } from '../../src/schema/index.js';

describe('Frontend URL Generation', () => {
  describe('buildWebUrl', () => {
    it('should build correct URLs for spells', () => {
      expect(buildWebUrl('spells', 'fireball')).toBe('https://open5e.com/spells/fireball');
      expect(buildWebUrl('spells', 'cure-wounds')).toBe('https://open5e.com/spells/cure-wounds');
      expect(buildWebUrl('spells', 'magic-missile')).toBe('https://open5e.com/spells/magic-missile');
    });

    it('should build correct URLs for monsters', () => {
      expect(buildWebUrl('monsters', 'goblin')).toBe('https://open5e.com/monsters/goblin');
      expect(buildWebUrl('monsters', 'adult-red-dragon')).toBe('https://open5e.com/monsters/adult-red-dragon');
      expect(buildWebUrl('monsters', 'ancient-gold-dragon')).toBe('https://open5e.com/monsters/ancient-gold-dragon');
    });

    it('should build correct URLs for classes', () => {
      expect(buildWebUrl('classes', 'fighter')).toBe('https://open5e.com/classes/fighter');
      expect(buildWebUrl('classes', 'wizard')).toBe('https://open5e.com/classes/wizard');
    });

    it('should build correct URLs for races', () => {
      expect(buildWebUrl('races', 'elf')).toBe('https://open5e.com/races/elf');
      expect(buildWebUrl('races', 'dwarf')).toBe('https://open5e.com/races/dwarf');
    });

    it('should build correct URLs for magic items', () => {
      // Note: magicitems maps to magic-items in the frontend URL
      expect(buildWebUrl('magicitems', 'vorpal-sword')).toBe('https://open5e.com/magic-items/vorpal-sword');
    });

    it('should build correct URLs for feats', () => {
      expect(buildWebUrl('feats', 'alert')).toBe('https://open5e.com/feats/alert');
    });

    it('should build correct URLs for backgrounds', () => {
      expect(buildWebUrl('backgrounds', 'acolyte')).toBe('https://open5e.com/backgrounds/acolyte');
    });

    it('should build correct URLs for conditions', () => {
      expect(buildWebUrl('conditions', 'blinded')).toBe('https://open5e.com/conditions/blinded');
    });

    it('should handle slugs with complex patterns', () => {
      expect(buildWebUrl('monsters', 'young-red-shadow-dragon')).toBe('https://open5e.com/monsters/young-red-shadow-dragon');
      expect(buildWebUrl('spells', 'tashas-hideous-laughter')).toBe('https://open5e.com/spells/tashas-hideous-laughter');
    });
  });

  describe('enrichWithWebUrl', () => {
    it('should add web_url to a resource', () => {
      const spell = { slug: 'fireball', name: 'Fireball', level: 3 };
      const enriched = enrichWithWebUrl(spell, 'spells');

      expect(enriched).toEqual({
        slug: 'fireball',
        name: 'Fireball',
        level: 3,
        web_url: 'https://open5e.com/spells/fireball'
      });
    });

    it('should preserve all original fields', () => {
      const monster = {
        slug: 'goblin',
        name: 'Goblin',
        hit_points: 7,
        armor_class: 15,
        special_abilities: [{ name: 'Nimble Escape' }]
      };
      const enriched = enrichWithWebUrl(monster, 'monsters');

      expect(enriched.slug).toBe('goblin');
      expect(enriched.name).toBe('Goblin');
      expect(enriched.hit_points).toBe(7);
      expect(enriched.armor_class).toBe(15);
      expect(enriched.special_abilities).toEqual([{ name: 'Nimble Escape' }]);
      expect(enriched.web_url).toBe('https://open5e.com/monsters/goblin');
    });
  });

  describe('enrichArrayWithWebUrls', () => {
    it('should add web_url to all resources in array', () => {
      const spells = [
        { slug: 'fireball', name: 'Fireball' },
        { slug: 'lightning-bolt', name: 'Lightning Bolt' },
        { slug: 'magic-missile', name: 'Magic Missile' }
      ];
      const enriched = enrichArrayWithWebUrls(spells, 'spells');

      expect(enriched).toHaveLength(3);
      expect(enriched[0].web_url).toBe('https://open5e.com/spells/fireball');
      expect(enriched[1].web_url).toBe('https://open5e.com/spells/lightning-bolt');
      expect(enriched[2].web_url).toBe('https://open5e.com/spells/magic-missile');
    });

    it('should return empty array for empty input', () => {
      const enriched = enrichArrayWithWebUrls([], 'spells');
      expect(enriched).toEqual([]);
    });
  });

  describe('getEndpointInfo', () => {
    it('should return endpoint information for all resource types', () => {
      const endpoints = getEndpointInfo();

      expect(endpoints).toBeInstanceOf(Array);
      expect(endpoints.length).toBeGreaterThan(0);

      // Check that each endpoint has required fields
      for (const endpoint of endpoints) {
        expect(endpoint).toHaveProperty('resource_type');
        expect(endpoint).toHaveProperty('api_version');
        expect(endpoint).toHaveProperty('api_url');
      }
    });

    it('should include v1 and v2 endpoints', () => {
      const endpoints = getEndpointInfo();
      const versions = endpoints.map(e => e.api_version);

      expect(versions).toContain('v1');
      expect(versions).toContain('v2');
    });

    it('should have correct API URLs', () => {
      const endpoints = getEndpointInfo();

      const spellsEndpoint = endpoints.find(e => e.resource_type === 'spells');
      expect(spellsEndpoint?.api_url).toContain('api.open5e.com');

      const monstersEndpoint = endpoints.find(e => e.resource_type === 'monsters');
      expect(monstersEndpoint?.api_url).toContain('api.open5e.com');
    });
  });

  describe('URL Consistency', () => {
    const resourceTypes: ResourceType[] = [
      'spells', 'monsters', 'classes', 'races',
      'feats', 'backgrounds', 'conditions'
    ];

    it('should generate consistent URLs for all resource types', () => {
      for (const type of resourceTypes) {
        const url = buildWebUrl(type, 'test-slug');
        expect(url).toMatch(/^https:\/\/open5e\.com\//);
        expect(url).toContain('test-slug');
      }
    });

    it('should not include API version in web URLs', () => {
      for (const type of resourceTypes) {
        const url = buildWebUrl(type, 'test-slug');
        expect(url).not.toContain('/v1/');
        expect(url).not.toContain('/v2/');
      }
    });

    it('should not include trailing slashes in web URLs', () => {
      for (const type of resourceTypes) {
        const url = buildWebUrl(type, 'test-slug');
        expect(url).not.toMatch(/\/$/);
      }
    });
  });
});
