/**
 * Schema exports - all Zod schemas for Open5e resources
 * @module schema
 */

// Common types
export {
  ResourceTypeSchema,
  type ResourceType,
  SlugSchema,
  type Slug,
  generateSlug,
  KNOWN_DOCUMENT_SLUGS,
  DocumentSlugSchema,
  type DocumentSlug,
  DocumentRefSchema,
  type DocumentRef,
  PaginationParamsSchema,
  type PaginationParams,
  PaginationResponseSchema,
  type PaginationResponse,
  BaseResourceSchema,
  type BaseResource,
  WithWebUrlSchema,
  type WithWebUrl,
  createListResponseSchema,
  createEnrichedListResponseSchema
} from './common.js';

// Spell schemas
export {
  SpellLevelSchema,
  type SpellLevel,
  SpellSchoolSchema,
  type SpellSchool,
  DamageTypeSchema,
  type DamageType,
  AbilitySchema,
  type Ability,
  CastingOptionSchema,
  type CastingOption,
  SpellSchema,
  type Spell,
  NewSpellSchema,
  type NewSpell,
  MinimalSpellSchema,
  type MinimalSpell,
  SpellFiltersSchema,
  type SpellFilters,
  validateSpell,
  validateNewSpell
} from './spell.js';

// Monster schemas
export {
  SizeSchema,
  type Size,
  MonsterTypeSchema,
  type MonsterType,
  ChallengeRatingSchema,
  type ChallengeRating,
  ChallengeRatingStringSchema,
  AbilityScoreSchema,
  type AbilityScore,
  SpeedSchema,
  type Speed,
  ActionSchema,
  type Action,
  SpecialAbilitySchema,
  type SpecialAbility,
  LegendaryActionSchema,
  type LegendaryAction,
  MonsterSchema,
  type Monster,
  MonsterFiltersSchema,
  type MonsterFilters,
  getAbilityModifier,
  getProficiencyBonus,
  validateMonster
} from './monster.js';
