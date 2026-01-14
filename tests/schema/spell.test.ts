/**
 * Tests for spell schema validation
 */

import { describe, it, expect } from 'vitest';
import {
  SpellSchema,
  SpellLevelSchema,
  SpellSchoolSchema,
  MinimalSpellSchema,
  validateSpell,
  validateNewSpell
} from '../../src/schema/spell.js';

// =============================================================================
// Test Fixtures
// =============================================================================

const validFireball = {
  slug: 'fireball',
  name: 'Fireball',
  level: 3,
  school: 'Evocation',
  desc: 'A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame.',
  higher_level: 'When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd.',
  casting_time: '1 action',
  duration: 'Instantaneous',
  verbal: true,
  somatic: true,
  material: true,
  material_specified: 'a tiny ball of bat guano and sulfur',
  concentration: false,
  ritual: false,
  range: '150 feet',
  document__slug: 'srd-2014'
};

const validCantrip = {
  slug: 'fire-bolt',
  name: 'Fire Bolt',
  level: 0,
  school: 'Evocation',
  desc: 'You hurl a mote of fire at a creature or object within range.',
  casting_time: '1 action',
  duration: 'Instantaneous',
  verbal: true,
  somatic: true,
  material: false,
  concentration: false,
  ritual: false,
  document__slug: 'srd-2014'
};

// =============================================================================
// SpellLevelSchema Tests
// =============================================================================

describe('SpellLevelSchema', () => {
  it('should accept level 0 (cantrip)', () => {
    expect(SpellLevelSchema.safeParse(0).success).toBe(true);
  });

  it('should accept levels 1-9', () => {
    for (let level = 1; level <= 9; level++) {
      expect(SpellLevelSchema.safeParse(level).success).toBe(true);
    }
  });

  it('should reject level 10+', () => {
    expect(SpellLevelSchema.safeParse(10).success).toBe(false);
    expect(SpellLevelSchema.safeParse(15).success).toBe(false);
  });

  it('should reject negative levels', () => {
    expect(SpellLevelSchema.safeParse(-1).success).toBe(false);
  });

  it('should reject non-integer levels', () => {
    expect(SpellLevelSchema.safeParse(1.5).success).toBe(false);
  });
});

// =============================================================================
// SpellSchoolSchema Tests
// =============================================================================

describe('SpellSchoolSchema', () => {
  const validSchools = [
    'Abjuration',
    'Conjuration',
    'Divination',
    'Enchantment',
    'Evocation',
    'Illusion',
    'Necromancy',
    'Transmutation'
  ];

  it('should accept all 8 schools', () => {
    for (const school of validSchools) {
      expect(SpellSchoolSchema.safeParse(school).success).toBe(true);
    }
  });

  it('should reject lowercase schools', () => {
    expect(SpellSchoolSchema.safeParse('evocation').success).toBe(false);
  });

  it('should reject invalid schools', () => {
    expect(SpellSchoolSchema.safeParse('Chromancy').success).toBe(false);
    expect(SpellSchoolSchema.safeParse('Wild Magic').success).toBe(false);
  });
});

// =============================================================================
// SpellSchema Tests
// =============================================================================

describe('SpellSchema', () => {
  describe('valid spells', () => {
    it('should accept valid fireball', () => {
      const result = SpellSchema.safeParse(validFireball);
      expect(result.success).toBe(true);
    });

    it('should accept valid cantrip', () => {
      const result = SpellSchema.safeParse(validCantrip);
      expect(result.success).toBe(true);
    });

    it('should accept ritual spell', () => {
      const ritualSpell = {
        ...validFireball,
        slug: 'detect-magic',
        name: 'Detect Magic',
        level: 1,
        school: 'Divination',
        ritual: true,
        concentration: true,
        duration: 'Concentration, up to 10 minutes'
      };
      const result = SpellSchema.safeParse(ritualSpell);
      expect(result.success).toBe(true);
    });
  });

  describe('invalid spells', () => {
    it('should reject spell with level > 9', () => {
      const invalidSpell = { ...validFireball, level: 15 };
      const result = SpellSchema.safeParse(invalidSpell);
      expect(result.success).toBe(false);
    });

    it('should reject spell with invalid school', () => {
      const invalidSpell = { ...validFireball, school: 'Chromancy' };
      const result = SpellSchema.safeParse(invalidSpell);
      expect(result.success).toBe(false);
    });

    it('should reject spell without required name', () => {
      const { name, ...noName } = validFireball;
      const result = SpellSchema.safeParse(noName);
      expect(result.success).toBe(false);
    });

    it('should reject spell without required slug', () => {
      const { slug, ...noSlug } = validFireball;
      const result = SpellSchema.safeParse(noSlug);
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// MinimalSpellSchema Tests
// =============================================================================

describe('MinimalSpellSchema', () => {
  it('should require all minimal fields', () => {
    const minimalSpell = {
      slug: 'test-spell',
      name: 'Test Spell',
      level: 1,
      school: 'Evocation',
      desc: 'A test spell description.',
      casting_time: '1 action',
      duration: 'Instantaneous',
      verbal: true,
      somatic: false,
      material: false,
      concentration: false,
      ritual: false,
      document__slug: 'srd-2014'
    };

    const result = MinimalSpellSchema.safeParse(minimalSpell);
    expect(result.success).toBe(true);
  });

  it('should reject missing required fields', () => {
    const incompleteSpell = {
      name: 'Test Spell',
      level: 1
    };

    const result = MinimalSpellSchema.safeParse(incompleteSpell);
    expect(result.success).toBe(false);
  });
});

// =============================================================================
// validateSpell Tests
// =============================================================================

describe('validateSpell', () => {
  it('should return valid=true for valid spell', () => {
    const result = validateSpell(validFireball);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should return errors with paths for invalid spell', () => {
    const invalidSpell = { ...validFireball, level: 15 };
    const result = validateSpell(invalidSpell);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].path).toBe('level');
  });

  it('should return multiple errors for multiple issues', () => {
    const invalidSpell = {
      ...validFireball,
      level: 15,
      school: 'Invalid',
      slug: 'INVALID SLUG'
    };
    const result = validateSpell(invalidSpell);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });
});

// =============================================================================
// validateNewSpell Tests
// =============================================================================

describe('validateNewSpell', () => {
  const newSpellData = {
    slug: 'custom-spell',
    name: 'Custom Spell',
    level: 2,
    school: 'Abjuration',
    desc: 'A custom spell for testing.',
    casting_time: '1 action',
    duration: '1 hour',
    verbal: true,
    somatic: true,
    material: false,
    concentration: true,
    ritual: false,
    document__slug: 'srd-2014'
  };

  it('should return valid=true for valid new spell', () => {
    const result = validateNewSpell(newSpellData);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should suggest slug from name when slug is missing', () => {
    const { slug, ...noSlug } = newSpellData;
    const spellWithName = { ...noSlug, name: 'Test Spell Name' };
    const result = validateNewSpell(spellWithName);
    expect(result.valid).toBe(false);
    expect(result.suggestions.some(s => s.includes('test-spell-name'))).toBe(true);
  });

  it('should suggest valid schools when school is invalid', () => {
    const invalidSchool = { ...newSpellData, school: 'Invalid' };
    const result = validateNewSpell(invalidSchool);
    expect(result.valid).toBe(false);
    expect(result.suggestions.some(s => s.includes('Evocation'))).toBe(true);
  });

  it('should warn about cantrip with higher_level text', () => {
    const cantripWithHigherLevel = {
      ...newSpellData,
      level: 0,
      higher_level: 'At higher levels...'
    };
    const result = validateNewSpell(cantripWithHigherLevel);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path === 'higher_level')).toBe(true);
  });

  it('should warn about concentration with instantaneous duration', () => {
    const concentrationInstant = {
      ...newSpellData,
      concentration: true,
      duration: 'Instantaneous'
    };
    const result = validateNewSpell(concentrationInstant);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path === 'duration')).toBe(true);
  });
});
