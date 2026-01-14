/**
 * Contributor tools exports
 * @module contributor
 */

export {
  // Validation schemas
  V1MonsterSchema,
  V1SpellSchema,
  V2CreatureSchema,
  V2SpellSchema,

  // Validation functions
  detectFormatVersion,
  validateV1Monster,
  validateV1Spell,
  validateV2Creature,
  validateV2Spell,
  validateFixture,
  checkUnicodeEscapes
} from './validate.js';

export {
  // Migration functions
  migrateMonsterV1ToV2,
  migrateSpellV1ToV2,
  migrateFixtures,

  // Utility functions
  generateSlug,
  generateV2Key,
  crToDecimal,
  normalizeSize,
  parseSpeedJson,
  parseDamageTypes,
  parseLanguages,
  parseSpellLevel,
  parseComponents,
  parseClasses,

  // Types
  type MigrationResult
} from './migrate.js';
