/**
 * Monster schema definitions
 * @module schema/monster
 */

import { z } from 'zod';
import { SlugSchema } from './common.js';

// =============================================================================
// Monster Enums
// =============================================================================

/**
 * Creature sizes
 */
export const SizeSchema = z.enum([
  'Tiny',
  'Small',
  'Medium',
  'Large',
  'Huge',
  'Gargantuan'
]);

export type Size = z.infer<typeof SizeSchema>;

/**
 * Creature types
 */
export const MonsterTypeSchema = z.enum([
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead'
]);

export type MonsterType = z.infer<typeof MonsterTypeSchema>;

/**
 * Challenge Rating values
 * Includes fractional CRs for weak monsters
 */
export const ChallengeRatingSchema = z.union([
  z.literal(0),
  z.literal(0.125),   // CR 1/8
  z.literal(0.25),    // CR 1/4
  z.literal(0.5),     // CR 1/2
  z.number().int().min(1).max(30)
]);

export type ChallengeRating = z.infer<typeof ChallengeRatingSchema>;

/**
 * Challenge rating as string (API format)
 */
export const ChallengeRatingStringSchema = z.string().regex(
  /^(0|1\/8|1\/4|1\/2|[1-9]|[12][0-9]|30)$/,
  'Invalid challenge rating format'
);

// =============================================================================
// Ability Scores
// =============================================================================

/**
 * Ability score value (1-30 for monsters)
 */
export const AbilityScoreSchema = z
  .number()
  .int()
  .min(1, 'Ability score minimum is 1')
  .max(30, 'Ability score maximum is 30');

export type AbilityScore = z.infer<typeof AbilityScoreSchema>;

// =============================================================================
// Movement
// =============================================================================

/**
 * Speed object with various movement types
 */
export const SpeedSchema = z.object({
  walk: z.number().int().min(0).optional().describe('Walking speed in feet'),
  fly: z.number().int().min(0).optional().describe('Flying speed in feet'),
  swim: z.number().int().min(0).optional().describe('Swimming speed in feet'),
  climb: z.number().int().min(0).optional().describe('Climbing speed in feet'),
  burrow: z.number().int().min(0).optional().describe('Burrowing speed in feet'),
  hover: z.boolean().optional().describe('Can hover while flying')
});

export type Speed = z.infer<typeof SpeedSchema>;

// =============================================================================
// Actions & Abilities
// =============================================================================

/**
 * Monster action (attack, ability use, etc.)
 */
export const ActionSchema = z.object({
  name: z.string().min(1).describe('Action name'),
  desc: z.string().describe('Full action description'),
  attack_bonus: z.number().int().optional().describe('Attack roll modifier'),
  damage_dice: z.string().optional().describe('Damage dice (e.g., "2d6+4")'),
  damage_bonus: z.number().int().optional().describe('Flat damage bonus')
});

export type Action = z.infer<typeof ActionSchema>;

/**
 * Special ability (passive features)
 */
export const SpecialAbilitySchema = z.object({
  name: z.string().min(1).describe('Ability name'),
  desc: z.string().describe('Ability description')
});

export type SpecialAbility = z.infer<typeof SpecialAbilitySchema>;

/**
 * Legendary action
 */
export const LegendaryActionSchema = z.object({
  name: z.string().min(1).describe('Legendary action name'),
  desc: z.string().describe('Legendary action description'),
  cost: z.number().int().min(1).max(3).optional().describe('Action cost (1-3)')
});

export type LegendaryAction = z.infer<typeof LegendaryActionSchema>;

// =============================================================================
// Full Monster Schema
// =============================================================================

/**
 * Complete monster statblock from Open5e API
 */
export const MonsterSchema = z.object({
  // Identity
  slug: SlugSchema.describe('URL-safe identifier'),
  name: z.string().min(1).describe('Monster name'),
  desc: z.string().optional().describe('Flavor description'),

  // Basic characteristics
  size: SizeSchema.describe('Creature size'),
  type: MonsterTypeSchema.describe('Creature type'),
  subtype: z.string().optional().describe('Creature subtype (e.g., "goblinoid")'),
  group: z.string().optional().describe('Monster group (e.g., "Dragons")'),
  alignment: z.string().describe('Alignment (e.g., "chaotic evil")'),

  // Defense
  armor_class: z.number().int().min(1).describe('Armor Class'),
  armor_desc: z.string().optional().describe('AC source (e.g., "natural armor")'),
  hit_points: z.number().int().min(1).describe('Average hit points'),
  hit_dice: z.string().describe('Hit dice expression (e.g., "18d12+90")'),

  // Movement
  speed: SpeedSchema.describe('Movement speeds'),

  // Ability Scores
  strength: AbilityScoreSchema,
  dexterity: AbilityScoreSchema,
  constitution: AbilityScoreSchema,
  intelligence: AbilityScoreSchema,
  wisdom: AbilityScoreSchema,
  charisma: AbilityScoreSchema,

  // Saving throw proficiencies (modifier values)
  strength_save: z.number().int().optional(),
  dexterity_save: z.number().int().optional(),
  constitution_save: z.number().int().optional(),
  intelligence_save: z.number().int().optional(),
  wisdom_save: z.number().int().optional(),
  charisma_save: z.number().int().optional(),

  // Skills
  perception: z.number().int().optional(),
  stealth: z.number().int().optional(),
  acrobatics: z.number().int().optional(),
  arcana: z.number().int().optional(),
  athletics: z.number().int().optional(),
  deception: z.number().int().optional(),
  history: z.number().int().optional(),
  insight: z.number().int().optional(),
  intimidation: z.number().int().optional(),
  investigation: z.number().int().optional(),
  medicine: z.number().int().optional(),
  nature: z.number().int().optional(),
  performance: z.number().int().optional(),
  persuasion: z.number().int().optional(),
  religion: z.number().int().optional(),
  sleight_of_hand: z.number().int().optional(),
  survival: z.number().int().optional(),

  // Damage modifiers
  damage_vulnerabilities: z.string().describe('Damage vulnerabilities'),
  damage_resistances: z.string().describe('Damage resistances'),
  damage_immunities: z.string().describe('Damage immunities'),
  condition_immunities: z.string().describe('Condition immunities'),

  // Senses & Communication
  senses: z.string().describe('Special senses (darkvision, etc.)'),
  languages: z.string().describe('Languages spoken'),

  // Challenge Rating
  challenge_rating: ChallengeRatingStringSchema.describe('CR as string'),
  cr: ChallengeRatingSchema.describe('CR as number'),

  // Abilities & Actions
  special_abilities: z.array(SpecialAbilitySchema).optional()
    .describe('Passive abilities'),
  actions: z.array(ActionSchema).optional()
    .describe('Standard actions'),
  bonus_actions: z.array(ActionSchema).optional()
    .describe('Bonus actions'),
  reactions: z.array(ActionSchema).optional()
    .describe('Reactions'),

  // Legendary
  legendary_desc: z.string().optional()
    .describe('Legendary actions intro text'),
  legendary_actions: z.array(ActionSchema).optional()
    .describe('Legendary actions'),

  // Lair
  lair_actions: z.array(ActionSchema).optional()
    .describe('Lair actions'),
  lair_desc: z.string().optional()
    .describe('Lair description'),

  // Environment
  environments: z.array(z.string()).optional()
    .describe('Typical environments'),

  // Metadata
  img_main: z.string().url().optional()
    .describe('Main image URL'),
  page_no: z.number().int().optional()
    .describe('Page number in source'),
  document__slug: SlugSchema
    .describe('Source document slug'),
  document__title: z.string().optional()
    .describe('Source document title'),
  document__license_url: z.string().url().optional()
    .describe('License URL'),
  document__url: z.string().url().optional()
    .describe('Source URL')
});

export type Monster = z.infer<typeof MonsterSchema>;

// =============================================================================
// Monster Filters
// =============================================================================

/**
 * Available filters for monster queries
 */
export const MonsterFiltersSchema = z.object({
  cr: ChallengeRatingSchema.optional()
    .describe('Exact challenge rating'),
  cr_gte: ChallengeRatingSchema.optional()
    .describe('Minimum challenge rating'),
  cr_lte: ChallengeRatingSchema.optional()
    .describe('Maximum challenge rating'),
  size: SizeSchema.optional()
    .describe('Filter by size'),
  type: MonsterTypeSchema.optional()
    .describe('Filter by creature type'),
  alignment: z.string().optional()
    .describe('Filter by alignment'),
  document__slug: SlugSchema.optional()
    .describe('Filter by source book')
});

export type MonsterFilters = z.infer<typeof MonsterFiltersSchema>;

// =============================================================================
// Validation Helpers
// =============================================================================

/**
 * Calculate ability modifier from score
 */
export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/**
 * Calculate expected proficiency bonus from CR
 */
export function getProficiencyBonus(cr: ChallengeRating): number {
  if (typeof cr !== 'number') return 2;
  if (cr < 1) return 2;
  if (cr <= 4) return 2;
  if (cr <= 8) return 3;
  if (cr <= 12) return 4;
  if (cr <= 16) return 5;
  if (cr <= 20) return 6;
  if (cr <= 24) return 7;
  if (cr <= 28) return 8;
  return 9;
}

/**
 * Validate a monster entry
 */
export function validateMonster(data: unknown): {
  valid: boolean;
  data?: Monster;
  errors: Array<{ path: string; message: string; code: string }>;
  warnings: Array<{ path: string; message: string }>;
} {
  const result = MonsterSchema.safeParse(data);
  const warnings: Array<{ path: string; message: string }> = [];

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      })),
      warnings
    };
  }

  const monster = result.data;

  // Check for common issues
  if (monster.hit_points < 1) {
    warnings.push({
      path: 'hit_points',
      message: 'Hit points should be at least 1'
    });
  }

  // Validate save modifiers against ability scores
  const abilities = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const;
  for (const ability of abilities) {
    const saveKey = `${ability}_save` as keyof Monster;
    const saveValue = monster[saveKey] as number | undefined;
    if (saveValue !== undefined) {
      const expectedMin = getAbilityModifier(monster[ability] as number);
      if (saveValue < expectedMin) {
        warnings.push({
          path: saveKey,
          message: `Save modifier ${saveValue} is lower than ability modifier ${expectedMin}`
        });
      }
    }
  }

  return { valid: true, data: monster, errors: [], warnings };
}
