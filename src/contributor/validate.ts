/**
 * Validation tools for contributing to open5e-api
 * Supports both v1 (flat JSON) and v2 (relational) formats
 * @module contributor/validate
 */

import { z } from 'zod';
import type { ValidationResult, ValidationError, ValidationWarning } from '../types.js';
import { SlugSchema, KNOWN_DOCUMENT_SLUGS } from '../schema/index.js';

// =============================================================================
// V1 Format Schemas (Flat JSON with JSON-encoded fields)
// =============================================================================

/**
 * V1 Monster schema matching open5e-api/api/models/monster.py
 */
export const V1MonsterSchema = z.object({
  // Django fixture wrapper
  model: z.literal('api.monster'),
  pk: z.string(),  // slug
  fields: z.object({
    // Identity
    name: z.string().min(1),
    slug: z.string().optional(),  // Usually derived from pk

    // Document reference (integer FK)
    document: z.number().int(),

    // Basic info
    size: z.enum(['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']),
    type: z.string(),
    subtype: z.string().optional(),
    group: z.string().nullable().optional(),
    alignment: z.string(),

    // Defense
    armor_class: z.number().int(),
    armor_desc: z.string().nullable().optional(),
    hit_points: z.number().int(),
    hit_dice: z.string(),

    // Speed (JSON string)
    speed_json: z.string().refine(
      (val) => { try { JSON.parse(val); return true; } catch { return false; } },
      'speed_json must be valid JSON'
    ),

    // Ability scores
    strength: z.number().int().min(1).max(30),
    dexterity: z.number().int().min(1).max(30),
    constitution: z.number().int().min(1).max(30),
    intelligence: z.number().int().min(1).max(30),
    wisdom: z.number().int().min(1).max(30),
    charisma: z.number().int().min(1).max(30),

    // Saves (nullable integers)
    strength_save: z.number().int().nullable().optional(),
    dexterity_save: z.number().int().nullable().optional(),
    constitution_save: z.number().int().nullable().optional(),
    intelligence_save: z.number().int().nullable().optional(),
    wisdom_save: z.number().int().nullable().optional(),
    charisma_save: z.number().int().nullable().optional(),

    // Skills (JSON string)
    skills_json: z.string().optional(),

    // Resistances/Immunities
    damage_vulnerabilities: z.string(),
    damage_resistances: z.string(),
    damage_immunities: z.string(),
    condition_immunities: z.string(),

    // Senses & Languages
    senses: z.string(),
    languages: z.string(),

    // Challenge
    challenge_rating: z.string(),

    // Actions (JSON strings)
    actions_json: z.string().optional(),
    special_abilities_json: z.string().optional(),
    reactions_json: z.string().optional(),
    legendary_desc: z.string().optional(),
    legendary_actions_json: z.string().optional(),

    // Environment (JSON string)
    environments_json: z.string().optional(),

    // Optional
    img_main: z.string().nullable().optional(),
    page_no: z.number().int().nullable().optional()
  })
});

/**
 * V1 Spell schema matching open5e-api/api/models/spell.py
 */
export const V1SpellSchema = z.object({
  model: z.literal('api.spell'),
  pk: z.string(),
  fields: z.object({
    name: z.string().min(1),
    slug: z.string().optional(),
    document: z.number().int(),

    desc: z.string(),
    higher_level: z.string().optional(),

    page: z.string().optional(),
    range: z.string(),
    components: z.string(),  // "V, S, M"
    material: z.string().optional(),

    ritual: z.enum(['yes', 'no']),
    duration: z.string(),
    concentration: z.enum(['yes', 'no']),
    casting_time: z.string(),

    level: z.string(),  // "3rd-level" or "Cantrip"
    level_int: z.number().int().min(0).max(9).optional(),
    school: z.string(),

    dnd_class: z.string(),  // Comma-separated classes
    archetype: z.string().optional(),
    circles: z.string().optional()
  })
});

// =============================================================================
// V2 Format Schemas (Relational structure)
// =============================================================================

/**
 * V2 Creature schema matching open5e-api/api_v2/models/creature.py
 */
export const V2CreatureSchema = z.object({
  model: z.literal('api_v2.creature'),
  pk: z.string(),  // "{document}_{slug}" composite key
  fields: z.object({
    name: z.string().min(1),
    document: z.string(),  // Document key (string FK)

    // Basic info (lowercase enums in v2)
    size: z.enum(['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']),
    type: z.string(),  // FK to creature type
    alignment: z.string().optional(),

    // Defense
    armor_class: z.number().int(),
    armor_class_description: z.string().optional(),
    hit_points: z.number().int(),
    hit_dice: z.string(),

    // Speed (structured in v2)
    walking_speed: z.number().int().nullable().optional(),
    flying_speed: z.number().int().nullable().optional(),
    swimming_speed: z.number().int().nullable().optional(),
    climbing_speed: z.number().int().nullable().optional(),
    burrowing_speed: z.number().int().nullable().optional(),
    hovering: z.boolean().optional(),

    // Ability scores
    strength: z.number().int().min(1).max(30),
    dexterity: z.number().int().min(1).max(30),
    constitution: z.number().int().min(1).max(30),
    intelligence: z.number().int().min(1).max(30),
    wisdom: z.number().int().min(1).max(30),
    charisma: z.number().int().min(1).max(30),

    // Challenge
    challenge_rating_decimal: z.string(),  // Decimal string like "10.000"
    experience_points: z.number().int().optional(),

    // Many-to-many (arrays of keys)
    languages: z.array(z.string()).optional(),
    damage_vulnerabilities: z.array(z.string()).optional(),
    damage_resistances: z.array(z.string()).optional(),
    damage_immunities: z.array(z.string()).optional(),
    condition_immunities: z.array(z.string()).optional()
  })
});

/**
 * V2 Spell schema matching open5e-api/api_v2/models/spell.py
 */
export const V2SpellSchema = z.object({
  model: z.literal('api_v2.spell'),
  pk: z.string(),  // "{document}_{slug}"
  fields: z.object({
    name: z.string().min(1),
    document: z.string(),

    level: z.number().int().min(0).max(9),
    school: z.string(),  // FK to spell school

    casting_time: z.string(),
    casting_time_unit: z.string().optional(),

    range_text: z.string().optional(),
    range_value: z.number().nullable().optional(),
    range_unit: z.string().optional(),

    verbal: z.boolean(),
    somatic: z.boolean(),
    material: z.boolean(),
    material_description: z.string().optional(),
    material_consumed: z.boolean().optional(),

    concentration: z.boolean(),
    ritual: z.boolean(),

    duration: z.string(),
    duration_unit: z.string().optional(),

    description: z.string(),
    higher_level_description: z.string().optional(),

    // Many-to-many
    classes: z.array(z.string()).optional()
  })
});

// =============================================================================
// Validation Functions
// =============================================================================

/**
 * Detect format version from data structure
 */
export function detectFormatVersion(data: unknown): 'v1' | 'v2' | 'unknown' {
  if (typeof data !== 'object' || data === null) return 'unknown';

  const obj = data as Record<string, unknown>;

  // Check model field
  if (typeof obj.model === 'string') {
    if (obj.model.startsWith('api.')) return 'v1';
    if (obj.model.startsWith('api_v2.')) return 'v2';
  }

  // Check for v1 patterns (JSON-encoded fields)
  const fields = obj.fields as Record<string, unknown> | undefined;
  if (fields) {
    if ('actions_json' in fields || 'speed_json' in fields) return 'v1';
    if ('walking_speed' in fields || 'challenge_rating_decimal' in fields) return 'v2';
  }

  return 'unknown';
}

/**
 * Validate a v1 monster fixture
 */
export function validateV1Monster(data: unknown): ValidationResult {
  const result = V1MonsterSchema.safeParse(data);

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      })),
      warnings: [],
      suggestions: generateV1MonsterSuggestions(data)
    };
  }

  // Additional semantic validations
  const warnings: ValidationWarning[] = [];
  const fields = result.data.fields;

  // Validate JSON fields are parseable and have expected structure
  try {
    const speed = JSON.parse(fields.speed_json);
    if (typeof speed !== 'object') {
      warnings.push({ path: 'fields.speed_json', message: 'speed_json should be an object' });
    }
  } catch {
    // Already caught by schema
  }

  if (fields.actions_json) {
    try {
      const actions = JSON.parse(fields.actions_json);
      if (!Array.isArray(actions)) {
        warnings.push({ path: 'fields.actions_json', message: 'actions_json should be an array' });
      }
    } catch {
      warnings.push({ path: 'fields.actions_json', message: 'actions_json is not valid JSON' });
    }
  }

  // Check CR validity
  const validCRs = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
  if (!validCRs.includes(fields.challenge_rating)) {
    warnings.push({
      path: 'fields.challenge_rating',
      message: `Unusual challenge rating: ${fields.challenge_rating}`
    });
  }

  return {
    valid: true,
    errors: [],
    warnings,
    suggestions: []
  };
}

/**
 * Validate a v1 spell fixture
 */
export function validateV1Spell(data: unknown): ValidationResult {
  const result = V1SpellSchema.safeParse(data);

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      })),
      warnings: [],
      suggestions: generateV1SpellSuggestions(data)
    };
  }

  const warnings: ValidationWarning[] = [];
  const fields = result.data.fields;

  // Validate school
  const validSchools = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment',
                        'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];
  if (!validSchools.includes(fields.school)) {
    warnings.push({
      path: 'fields.school',
      message: `Unknown school: ${fields.school}. Expected: ${validSchools.join(', ')}`
    });
  }

  // Validate level format
  const levelMatch = fields.level.match(/^(\d+)(st|nd|rd|th)-level$|^Cantrip$/i);
  if (!levelMatch && fields.level !== 'Cantrip') {
    warnings.push({
      path: 'fields.level',
      message: 'Level should be "Cantrip" or "Xth-level" format'
    });
  }

  return {
    valid: true,
    errors: [],
    warnings,
    suggestions: []
  };
}

/**
 * Validate a v2 creature fixture
 */
export function validateV2Creature(data: unknown): ValidationResult {
  const result = V2CreatureSchema.safeParse(data);

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      })),
      warnings: [],
      suggestions: generateV2CreatureSuggestions(data)
    };
  }

  const warnings: ValidationWarning[] = [];
  const { pk, fields } = result.data;

  // Validate pk format: {document}_{slug}
  if (!pk.startsWith(fields.document + '_')) {
    warnings.push({
      path: 'pk',
      message: `pk should start with document key: expected "${fields.document}_..." got "${pk}"`
    });
  }

  // Validate challenge_rating_decimal format
  if (!/^\d+\.\d{3}$/.test(fields.challenge_rating_decimal)) {
    warnings.push({
      path: 'fields.challenge_rating_decimal',
      message: 'challenge_rating_decimal should be "X.XXX" format (e.g., "10.000")'
    });
  }

  return {
    valid: true,
    errors: [],
    warnings,
    suggestions: []
  };
}

/**
 * Validate a v2 spell fixture
 */
export function validateV2Spell(data: unknown): ValidationResult {
  const result = V2SpellSchema.safeParse(data);

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      })),
      warnings: [],
      suggestions: generateV2SpellSuggestions(data)
    };
  }

  const warnings: ValidationWarning[] = [];
  const { pk, fields } = result.data;

  // Validate pk format
  if (!pk.startsWith(fields.document + '_')) {
    warnings.push({
      path: 'pk',
      message: `pk should start with document key: expected "${fields.document}_..." got "${pk}"`
    });
  }

  return {
    valid: true,
    errors: [],
    warnings,
    suggestions: []
  };
}

// =============================================================================
// Suggestion Generators
// =============================================================================

function generateV1MonsterSuggestions(data: unknown): string[] {
  const suggestions: string[] = [];
  const obj = data as Record<string, unknown>;

  if (!obj.model) {
    suggestions.push('Add "model": "api.monster" for v1 monster fixtures');
  }
  if (!obj.pk) {
    const fields = obj.fields as Record<string, unknown> | undefined;
    if (fields?.name) {
      const slug = (fields.name as string).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      suggestions.push(`Generate pk from name: "${slug}"`);
    }
  }

  return suggestions;
}

function generateV1SpellSuggestions(data: unknown): string[] {
  const suggestions: string[] = [];
  const obj = data as Record<string, unknown>;

  if (!obj.model) {
    suggestions.push('Add "model": "api.spell" for v1 spell fixtures');
  }

  const fields = obj.fields as Record<string, unknown> | undefined;
  if (fields?.level_int === undefined && fields?.level) {
    const levelStr = fields.level as string;
    const match = levelStr.match(/^(\d+)/);
    if (match) {
      suggestions.push(`Add level_int: ${match[1]} based on level "${levelStr}"`);
    } else if (levelStr.toLowerCase() === 'cantrip') {
      suggestions.push('Add level_int: 0 for cantrips');
    }
  }

  return suggestions;
}

function generateV2CreatureSuggestions(data: unknown): string[] {
  const suggestions: string[] = [];
  const obj = data as Record<string, unknown>;

  if (!obj.model) {
    suggestions.push('Add "model": "api_v2.creature" for v2 creature fixtures');
  }

  const fields = obj.fields as Record<string, unknown> | undefined;
  if (fields && !obj.pk && fields.document && fields.name) {
    const slug = (fields.name as string).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    suggestions.push(`Generate pk: "${fields.document}_${slug}"`);
  }

  // Suggest lowercase for size
  if (fields?.size && typeof fields.size === 'string') {
    const size = fields.size;
    if (size !== size.toLowerCase()) {
      suggestions.push(`V2 uses lowercase size: "${size.toLowerCase()}" instead of "${size}"`);
    }
  }

  return suggestions;
}

function generateV2SpellSuggestions(data: unknown): string[] {
  const suggestions: string[] = [];
  const obj = data as Record<string, unknown>;

  if (!obj.model) {
    suggestions.push('Add "model": "api_v2.spell" for v2 spell fixtures');
  }

  return suggestions;
}

// =============================================================================
// Unicode Validation (from scripts/data_test.py)
// =============================================================================

/**
 * Check for problematic unicode escapes in JSON
 * Open5e prefers actual unicode characters over \uXXXX escapes
 */
export function checkUnicodeEscapes(jsonString: string): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Find all \uXXXX sequences
  const escapePattern = /\\u[0-9a-fA-F]{4}/g;
  let match;

  while ((match = escapePattern.exec(jsonString)) !== null) {
    warnings.push({
      path: `position:${match.index}`,
      message: `Unicode escape found: ${match[0]}. Consider using the actual character instead.`
    });
  }

  return warnings;
}

// =============================================================================
// Main Validation Entry Point
// =============================================================================

/**
 * Validate any fixture data, auto-detecting format and type
 */
export function validateFixture(data: unknown): ValidationResult & { format: 'v1' | 'v2' | 'unknown'; type: string } {
  const format = detectFormatVersion(data);
  const obj = data as Record<string, unknown>;
  const model = obj.model as string | undefined;

  if (format === 'v1') {
    if (model === 'api.monster') {
      return { ...validateV1Monster(data), format, type: 'monster' };
    }
    if (model === 'api.spell') {
      return { ...validateV1Spell(data), format, type: 'spell' };
    }
  }

  if (format === 'v2') {
    if (model === 'api_v2.creature') {
      return { ...validateV2Creature(data), format, type: 'creature' };
    }
    if (model === 'api_v2.spell') {
      return { ...validateV2Spell(data), format, type: 'spell' };
    }
  }

  return {
    valid: false,
    errors: [{ path: 'model', message: 'Unrecognized model type', code: 'unknown_model' }],
    warnings: [],
    suggestions: [
      'V1 models: api.monster, api.spell, api.charclass, etc.',
      'V2 models: api_v2.creature, api_v2.spell, api_v2.characterclass, etc.'
    ],
    format,
    type: 'unknown'
  };
}
