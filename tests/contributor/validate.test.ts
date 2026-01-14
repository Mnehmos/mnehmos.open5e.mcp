/**
 * Tests for contributor validation tools
 */

import { describe, it, expect } from 'vitest';
import {
  detectFormatVersion,
  validateV1Monster,
  validateV1Spell,
  validateV2Creature,
  validateV2Spell,
  validateFixture,
  checkUnicodeEscapes
} from '../../src/contributor/validate.js';

// =============================================================================
// Test Fixtures
// =============================================================================

const validV1Monster = {
  model: 'api.monster',
  pk: 'goblin',
  fields: {
    name: 'Goblin',
    document: 32,
    size: 'Small',
    type: 'humanoid',
    subtype: 'goblinoid',
    alignment: 'neutral evil',
    armor_class: 15,
    armor_desc: 'leather armor, shield',
    hit_points: 7,
    hit_dice: '2d6',
    speed_json: '{"walk": 30}',
    strength: 8,
    dexterity: 14,
    constitution: 10,
    intelligence: 10,
    wisdom: 8,
    charisma: 8,
    damage_vulnerabilities: '',
    damage_resistances: '',
    damage_immunities: '',
    condition_immunities: '',
    senses: 'darkvision 60 ft., passive Perception 9',
    languages: 'Common, Goblin',
    challenge_rating: '1/4',
    actions_json: '[{"name": "Scimitar", "desc": "Melee Weapon Attack..."}]'
  }
};

const validV1Spell = {
  model: 'api.spell',
  pk: 'fireball',
  fields: {
    name: 'Fireball',
    document: 32,
    desc: 'A bright streak flashes from your pointing finger...',
    higher_level: 'When you cast this spell using a spell slot of 4th level or higher...',
    range: '150 feet',
    components: 'V, S, M',
    material: 'a tiny ball of bat guano and sulfur',
    ritual: 'no',
    duration: 'Instantaneous',
    concentration: 'no',
    casting_time: '1 action',
    level: '3rd-level',
    level_int: 3,
    school: 'Evocation',
    dnd_class: 'Sorcerer, Wizard'
  }
};

const validV2Creature = {
  model: 'api_v2.creature',
  pk: 'srd-2024_goblin',
  fields: {
    name: 'Goblin',
    document: 'srd-2024',
    size: 'small',
    type: 'humanoid',
    alignment: 'neutral evil',
    armor_class: 15,
    armor_class_description: 'leather armor, shield',
    hit_points: 7,
    hit_dice: '2d6',
    walking_speed: 30,
    strength: 8,
    dexterity: 14,
    constitution: 10,
    intelligence: 10,
    wisdom: 8,
    charisma: 8,
    challenge_rating_decimal: '0.250',
    languages: ['common', 'goblin'],
    damage_vulnerabilities: [],
    damage_resistances: [],
    damage_immunities: [],
    condition_immunities: []
  }
};

const validV2Spell = {
  model: 'api_v2.spell',
  pk: 'srd-2024_fireball',
  fields: {
    name: 'Fireball',
    document: 'srd-2024',
    level: 3,
    school: 'evocation',
    casting_time: '1 action',
    range_text: '150 feet',
    verbal: true,
    somatic: true,
    material: true,
    material_description: 'a tiny ball of bat guano and sulfur',
    concentration: false,
    ritual: false,
    duration: 'Instantaneous',
    description: 'A bright streak flashes from your pointing finger...',
    higher_level_description: 'When you cast this spell using a spell slot of 4th level or higher...',
    classes: ['sorcerer', 'wizard']
  }
};

// =============================================================================
// Format Detection Tests
// =============================================================================

describe('detectFormatVersion', () => {
  it('should detect v1 format from api.* model', () => {
    expect(detectFormatVersion(validV1Monster)).toBe('v1');
    expect(detectFormatVersion(validV1Spell)).toBe('v1');
  });

  it('should detect v2 format from api_v2.* model', () => {
    expect(detectFormatVersion(validV2Creature)).toBe('v2');
    expect(detectFormatVersion(validV2Spell)).toBe('v2');
  });

  it('should detect v1 from JSON-encoded fields', () => {
    const v1Like = {
      fields: {
        actions_json: '[]',
        speed_json: '{}'
      }
    };
    expect(detectFormatVersion(v1Like)).toBe('v1');
  });

  it('should detect v2 from structured fields', () => {
    const v2Like = {
      fields: {
        walking_speed: 30,
        challenge_rating_decimal: '1.000'
      }
    };
    expect(detectFormatVersion(v2Like)).toBe('v2');
  });

  it('should return unknown for unrecognized format', () => {
    expect(detectFormatVersion({})).toBe('unknown');
    expect(detectFormatVersion({ model: 'other.model' })).toBe('unknown');
    expect(detectFormatVersion(null)).toBe('unknown');
  });
});

// =============================================================================
// V1 Monster Validation Tests
// =============================================================================

describe('validateV1Monster', () => {
  it('should accept valid v1 monster', () => {
    const result = validateV1Monster(validV1Monster);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should reject monster with missing required fields', () => {
    const invalid = {
      model: 'api.monster',
      pk: 'test',
      fields: {
        name: 'Test'
        // Missing many required fields
      }
    };
    const result = validateV1Monster(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('should reject invalid size', () => {
    const invalid = {
      ...validV1Monster,
      fields: { ...validV1Monster.fields, size: 'Giant' }
    };
    const result = validateV1Monster(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.path.includes('size'))).toBe(true);
  });

  it('should reject invalid speed_json', () => {
    const invalid = {
      ...validV1Monster,
      fields: { ...validV1Monster.fields, speed_json: 'not valid json' }
    };
    const result = validateV1Monster(invalid);
    expect(result.valid).toBe(false);
  });

  it('should warn about unusual challenge rating', () => {
    const unusual = {
      ...validV1Monster,
      fields: { ...validV1Monster.fields, challenge_rating: '50' }
    };
    const result = validateV1Monster(unusual);
    expect(result.valid).toBe(true);  // Still valid, just a warning
    expect(result.warnings.some(w => w.path.includes('challenge_rating'))).toBe(true);
  });
});

// =============================================================================
// V1 Spell Validation Tests
// =============================================================================

describe('validateV1Spell', () => {
  it('should accept valid v1 spell', () => {
    const result = validateV1Spell(validV1Spell);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should reject spell with missing fields', () => {
    const invalid = {
      model: 'api.spell',
      pk: 'test',
      fields: {
        name: 'Test Spell'
      }
    };
    const result = validateV1Spell(invalid);
    expect(result.valid).toBe(false);
  });

  it('should reject invalid ritual value', () => {
    const invalid = {
      ...validV1Spell,
      fields: { ...validV1Spell.fields, ritual: 'maybe' as any }
    };
    const result = validateV1Spell(invalid);
    expect(result.valid).toBe(false);
  });

  it('should warn about unknown school', () => {
    const unusual = {
      ...validV1Spell,
      fields: { ...validV1Spell.fields, school: 'Chromancy' }
    };
    const result = validateV1Spell(unusual);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path.includes('school'))).toBe(true);
  });
});

// =============================================================================
// V2 Creature Validation Tests
// =============================================================================

describe('validateV2Creature', () => {
  it('should accept valid v2 creature', () => {
    const result = validateV2Creature(validV2Creature);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should reject invalid size (must be lowercase)', () => {
    const invalid = {
      ...validV2Creature,
      fields: { ...validV2Creature.fields, size: 'Small' }  // Should be lowercase
    };
    const result = validateV2Creature(invalid);
    expect(result.valid).toBe(false);
  });

  it('should warn about pk not matching document', () => {
    const mismatch = {
      ...validV2Creature,
      pk: 'wrong-doc_goblin'  // Doesn't match document: srd-2024
    };
    const result = validateV2Creature(mismatch);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path === 'pk')).toBe(true);
  });

  it('should warn about invalid challenge_rating_decimal format', () => {
    const badFormat = {
      ...validV2Creature,
      fields: { ...validV2Creature.fields, challenge_rating_decimal: '0.25' }  // Should be 0.250
    };
    const result = validateV2Creature(badFormat);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path.includes('challenge_rating_decimal'))).toBe(true);
  });
});

// =============================================================================
// V2 Spell Validation Tests
// =============================================================================

describe('validateV2Spell', () => {
  it('should accept valid v2 spell', () => {
    const result = validateV2Spell(validV2Spell);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should reject spell level > 9', () => {
    const invalid = {
      ...validV2Spell,
      fields: { ...validV2Spell.fields, level: 10 }
    };
    const result = validateV2Spell(invalid);
    expect(result.valid).toBe(false);
  });

  it('should warn about pk not matching document', () => {
    const mismatch = {
      ...validV2Spell,
      pk: 'other-doc_fireball'
    };
    const result = validateV2Spell(mismatch);
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.path === 'pk')).toBe(true);
  });
});

// =============================================================================
// Generic Fixture Validation Tests
// =============================================================================

describe('validateFixture', () => {
  it('should auto-detect and validate v1 monster', () => {
    const result = validateFixture(validV1Monster);
    expect(result.valid).toBe(true);
    expect(result.format).toBe('v1');
    expect(result.type).toBe('monster');
  });

  it('should auto-detect and validate v2 creature', () => {
    const result = validateFixture(validV2Creature);
    expect(result.valid).toBe(true);
    expect(result.format).toBe('v2');
    expect(result.type).toBe('creature');
  });

  it('should return error for unknown model', () => {
    const unknown = { model: 'api.unknown', pk: 'test', fields: {} };
    const result = validateFixture(unknown);
    expect(result.valid).toBe(false);
    expect(result.type).toBe('unknown');
  });
});

// =============================================================================
// Unicode Validation Tests
// =============================================================================

describe('checkUnicodeEscapes', () => {
  it('should detect unicode escapes', () => {
    const jsonWithEscapes = '{"name": "Fran\\u00e7ois"}';
    const warnings = checkUnicodeEscapes(jsonWithEscapes);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('should not warn for clean JSON', () => {
    const cleanJson = '{"name": "François"}';
    const warnings = checkUnicodeEscapes(cleanJson);
    expect(warnings).toHaveLength(0);
  });

  it('should find multiple escapes', () => {
    const multipleEscapes = '{"a": "\\u0041", "b": "\\u0042"}';
    const warnings = checkUnicodeEscapes(multipleEscapes);
    expect(warnings.length).toBe(2);
  });
});
