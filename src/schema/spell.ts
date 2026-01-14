/**
 * Spell schema definitions
 * @module schema/spell
 */

import { z } from 'zod';
import { SlugSchema, DocumentRefSchema } from './common.js';

// =============================================================================
// Spell Enums
// =============================================================================

/**
 * Spell level (0 = cantrip, 1-9 = leveled spells)
 */
export const SpellLevelSchema = z
  .number()
  .int()
  .min(0, 'Spell level cannot be negative')
  .max(9, 'Spell level cannot exceed 9');

export type SpellLevel = z.infer<typeof SpellLevelSchema>;

/**
 * Schools of magic
 */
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

export type SpellSchool = z.infer<typeof SpellSchoolSchema>;

/**
 * Damage types (for spells that deal damage)
 */
export const DamageTypeSchema = z.enum([
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder'
]);

export type DamageType = z.infer<typeof DamageTypeSchema>;

/**
 * Saving throw abilities
 */
export const AbilitySchema = z.enum([
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma'
]);

export type Ability = z.infer<typeof AbilitySchema>;

// =============================================================================
// Spell Components
// =============================================================================

/**
 * Casting option for spells with multiple modes
 */
export const CastingOptionSchema = z.object({
  type: z.string().describe('Type of casting option'),
  damage_roll: z.string().optional().describe('Damage dice for this option'),
  duration: z.string().optional().describe('Duration for this option')
});

export type CastingOption = z.infer<typeof CastingOptionSchema>;

// =============================================================================
// Full Spell Schema (API Response)
// =============================================================================

/**
 * Complete spell data from Open5e API v2
 */
export const SpellSchema = z.object({
  // Identity
  url: z.string().url().optional().describe('API URL'),
  key: z.string().optional().describe('Unique key'),
  slug: SlugSchema.describe('URL-safe identifier'),
  name: z.string().min(1).describe('Spell name'),

  // Source document
  document: DocumentRefSchema.optional().describe('Source book reference'),

  // Core properties
  level: SpellLevelSchema.describe('Spell level (0 for cantrips)'),
  school: SpellSchoolSchema.describe('School of magic'),
  desc: z.string().describe('Full spell description'),
  higher_level: z.string().optional().describe('Effects when cast at higher levels'),

  // Casting requirements
  casting_time: z.string().describe('Time to cast (action, bonus action, etc.)'),
  verbal: z.boolean().describe('Requires verbal component'),
  somatic: z.boolean().describe('Requires somatic component'),
  material: z.boolean().describe('Requires material component'),
  material_specified: z.string().optional().describe('Specific materials needed'),
  material_cost: z.string().optional().describe('GP cost of materials'),
  material_consumed: z.boolean().optional().describe('Whether materials are consumed'),

  // Duration & Concentration
  duration: z.string().describe('How long the spell lasts'),
  concentration: z.boolean().describe('Requires concentration'),
  ritual: z.boolean().describe('Can be cast as ritual'),

  // Range & Targeting
  range: z.string().optional().describe('Range category'),
  range_text: z.string().optional().describe('Human-readable range'),
  range_unit: z.string().optional().describe('Unit of range measurement'),
  target_type: z.string().optional().describe('Type of target'),
  target_count: z.string().optional().describe('Number of targets'),

  // Area of Effect
  shape_type: z.string().optional().describe('AoE shape (cone, sphere, etc.)'),
  shape_size: z.number().optional().describe('AoE size in units'),
  shape_size_unit: z.string().optional().describe('Unit for AoE size'),

  // Combat effects
  saving_throw_ability: z.string().optional().describe('Ability for save'),
  attack_roll: z.boolean().optional().describe('Requires attack roll'),
  damage_roll: z.string().optional().describe('Damage dice expression'),
  damage_types: z.array(z.string()).optional().describe('Types of damage dealt'),

  // Class associations
  classes: z.array(z.string()).optional().describe('Classes that can cast this'),

  // Advanced casting
  casting_options: z.array(CastingOptionSchema).optional()
    .describe('Multiple casting modes'),
  reaction_condition: z.string().optional()
    .describe('Trigger for reaction spells')
});

export type Spell = z.infer<typeof SpellSchema>;

// =============================================================================
// New Spell Validation (for contributors)
// =============================================================================

/**
 * Schema for validating new spell entries
 * Omits auto-generated fields, requires document slug
 */
export const NewSpellSchema = SpellSchema
  .omit({
    url: true,
    key: true,
    document: true
  })
  .extend({
    document__slug: SlugSchema.describe('Target source document')
  });

export type NewSpell = z.infer<typeof NewSpellSchema>;

/**
 * Minimal required fields for a valid spell
 */
export const MinimalSpellSchema = z.object({
  slug: SlugSchema,
  name: z.string().min(1),
  level: SpellLevelSchema,
  school: SpellSchoolSchema,
  desc: z.string().min(1),
  casting_time: z.string().min(1),
  duration: z.string().min(1),
  verbal: z.boolean(),
  somatic: z.boolean(),
  material: z.boolean(),
  concentration: z.boolean(),
  ritual: z.boolean(),
  document__slug: SlugSchema
});

export type MinimalSpell = z.infer<typeof MinimalSpellSchema>;

// =============================================================================
// Spell Filters (for list/search)
// =============================================================================

/**
 * Available filters for spell queries
 */
export const SpellFiltersSchema = z.object({
  level: SpellLevelSchema.optional().describe('Filter by spell level'),
  level_gte: SpellLevelSchema.optional().describe('Minimum spell level'),
  level_lte: SpellLevelSchema.optional().describe('Maximum spell level'),
  school: SpellSchoolSchema.optional().describe('Filter by school'),
  ritual: z.boolean().optional().describe('Filter by ritual capability'),
  concentration: z.boolean().optional().describe('Filter by concentration'),
  classes: z.string().optional().describe('Filter by class (e.g., "wizard")'),
  document__slug: SlugSchema.optional().describe('Filter by source book')
});

export type SpellFilters = z.infer<typeof SpellFiltersSchema>;

// =============================================================================
// Validation Helpers
// =============================================================================

/**
 * Validate a spell entry and return detailed errors
 */
export function validateSpell(data: unknown): {
  valid: boolean;
  data?: Spell;
  errors: Array<{ path: string; message: string; code: string }>;
} {
  const result = SpellSchema.safeParse(data);

  if (result.success) {
    return { valid: true, data: result.data, errors: [] };
  }

  const errors = result.error.issues.map(issue => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code
  }));

  return { valid: false, errors };
}

/**
 * Validate a new spell entry (stricter validation)
 */
export function validateNewSpell(data: unknown): {
  valid: boolean;
  data?: NewSpell;
  errors: Array<{ path: string; message: string; code: string }>;
  warnings: Array<{ path: string; message: string }>;
  suggestions: string[];
} {
  const result = MinimalSpellSchema.safeParse(data);
  const warnings: Array<{ path: string; message: string }> = [];
  const suggestions: string[] = [];

  if (!result.success) {
    const errors = result.error.issues.map(issue => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code
    }));

    // Add helpful suggestions based on errors
    for (const error of errors) {
      if (error.path === 'slug') {
        const name = (data as any)?.name;
        if (name && typeof name === 'string') {
          const suggestedSlug = name
            .toLowerCase()
            .replace(/['']/g, '')
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-');
          suggestions.push(`Generate slug from name: '${suggestedSlug}'`);
        }
      }
      if (error.path === 'school') {
        suggestions.push(
          'Valid schools: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation'
        );
      }
    }

    return { valid: false, errors, warnings, suggestions };
  }

  // Check for warnings (valid but suboptimal)
  const spell = data as any;

  if (spell.level === 0 && spell.higher_level) {
    warnings.push({
      path: 'higher_level',
      message: 'Cantrips typically scale automatically, not via higher_level text'
    });
  }

  if (spell.concentration && spell.duration === 'Instantaneous') {
    warnings.push({
      path: 'duration',
      message: 'Instantaneous spells typically do not require concentration'
    });
  }

  return {
    valid: true,
    data: result.data as NewSpell,
    errors: [],
    warnings,
    suggestions
  };
}
