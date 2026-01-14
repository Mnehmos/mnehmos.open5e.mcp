/**
 * Tests for common schema types
 */

import { describe, it, expect } from 'vitest';
import {
  SlugSchema,
  generateSlug,
  ResourceTypeSchema,
  DocumentSlugSchema,
  PaginationParamsSchema,
  KNOWN_DOCUMENT_SLUGS
} from '../../src/schema/common.js';

describe('SlugSchema', () => {
  describe('valid slugs', () => {
    it('should accept lowercase letters', () => {
      expect(SlugSchema.safeParse('fireball').success).toBe(true);
    });

    it('should accept numbers', () => {
      expect(SlugSchema.safeParse('cure-wounds-2').success).toBe(true);
    });

    it('should accept hyphens', () => {
      expect(SlugSchema.safeParse('adult-red-dragon').success).toBe(true);
    });

    it('should accept single character', () => {
      expect(SlugSchema.safeParse('a').success).toBe(true);
    });
  });

  describe('invalid slugs', () => {
    it('should reject uppercase letters', () => {
      const result = SlugSchema.safeParse('Fireball');
      expect(result.success).toBe(false);
    });

    it('should reject spaces', () => {
      const result = SlugSchema.safeParse('cure wounds');
      expect(result.success).toBe(false);
    });

    it('should accept underscores (v2 API compatibility)', () => {
      // v2 API uses underscores in key format: {document}_{slug}
      const result = SlugSchema.safeParse('srd-2014_fireball');
      expect(result.success).toBe(true);
    });

    it('should reject special characters', () => {
      const result = SlugSchema.safeParse("fireball's");
      expect(result.success).toBe(false);
    });

    it('should reject empty string', () => {
      const result = SlugSchema.safeParse('');
      expect(result.success).toBe(false);
    });
  });
});

describe('generateSlug', () => {
  it('should lowercase the name', () => {
    expect(generateSlug('Fireball')).toBe('fireball');
  });

  it('should replace spaces with hyphens', () => {
    expect(generateSlug('Cure Wounds')).toBe('cure-wounds');
  });

  it('should remove apostrophes', () => {
    expect(generateSlug("Tasha's Hideous Laughter")).toBe('tashas-hideous-laughter');
  });

  it('should remove special characters', () => {
    expect(generateSlug('Bigby\'s Hand (Greater)')).toBe('bigbys-hand-greater');
  });

  it('should collapse multiple hyphens', () => {
    expect(generateSlug('Test - Spell')).toBe('test-spell');
  });

  it('should trim leading/trailing hyphens', () => {
    expect(generateSlug(' Spell Name ')).toBe('spell-name');
  });

  it('should handle complex names', () => {
    expect(generateSlug("Mordenkainen's Private Sanctum")).toBe('mordenkainens-private-sanctum');
  });
});

describe('ResourceTypeSchema', () => {
  it('should accept valid resource types', () => {
    const validTypes = ['spells', 'monsters', 'classes', 'races', 'feats', 'backgrounds'];
    for (const type of validTypes) {
      expect(ResourceTypeSchema.safeParse(type).success).toBe(true);
    }
  });

  it('should reject invalid resource types', () => {
    expect(ResourceTypeSchema.safeParse('invalid').success).toBe(false);
    expect(ResourceTypeSchema.safeParse('spell').success).toBe(false); // singular
    expect(ResourceTypeSchema.safeParse('Spells').success).toBe(false); // capitalized
  });
});

describe('DocumentSlugSchema', () => {
  it('should accept known document slugs', () => {
    expect(DocumentSlugSchema.safeParse('srd-2014').success).toBe(true);
    expect(DocumentSlugSchema.safeParse('tob').success).toBe(true);
    expect(DocumentSlugSchema.safeParse('deepm').success).toBe(true);
  });

  it('should reject unknown document slugs', () => {
    expect(DocumentSlugSchema.safeParse('unknown-book').success).toBe(false);
    expect(DocumentSlugSchema.safeParse('phb').success).toBe(false); // Not OGL
  });

  it('should have all expected documents', () => {
    expect(KNOWN_DOCUMENT_SLUGS).toContain('srd-2014');
    expect(KNOWN_DOCUMENT_SLUGS).toContain('srd-2024');
    expect(KNOWN_DOCUMENT_SLUGS).toContain('tob');
    expect(KNOWN_DOCUMENT_SLUGS).toContain('tob2');
    expect(KNOWN_DOCUMENT_SLUGS).toContain('tob3');
  });
});

describe('PaginationParamsSchema', () => {
  it('should accept valid pagination params', () => {
    const result = PaginationParamsSchema.safeParse({ limit: 20, offset: 0 });
    expect(result.success).toBe(true);
  });

  it('should apply defaults', () => {
    const result = PaginationParamsSchema.parse({});
    expect(result.limit).toBe(20);
    expect(result.offset).toBe(0);
  });

  it('should reject limit > 100', () => {
    const result = PaginationParamsSchema.safeParse({ limit: 200 });
    expect(result.success).toBe(false);
  });

  it('should reject negative offset', () => {
    const result = PaginationParamsSchema.safeParse({ offset: -1 });
    expect(result.success).toBe(false);
  });

  it('should reject limit < 1', () => {
    const result = PaginationParamsSchema.safeParse({ limit: 0 });
    expect(result.success).toBe(false);
  });
});
