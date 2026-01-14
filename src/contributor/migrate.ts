/**
 * Migration helpers for converting v1 to v2 format
 * Based on patterns from open5e-api/scripts/data_manipulation/
 * @module contributor/migrate
 */

import { sha256 } from '../utils.js';

// =============================================================================
// Types
// =============================================================================

interface V1MonsterFields {
  name: string;
  size: string;
  type: string;
  subtype?: string;
  alignment: string;
  armor_class: number;
  armor_desc?: string | null;
  hit_points: number;
  hit_dice: string;
  speed_json: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  strength_save?: number | null;
  dexterity_save?: number | null;
  constitution_save?: number | null;
  intelligence_save?: number | null;
  wisdom_save?: number | null;
  charisma_save?: number | null;
  damage_vulnerabilities: string;
  damage_resistances: string;
  damage_immunities: string;
  condition_immunities: string;
  senses: string;
  languages: string;
  challenge_rating: string;
  actions_json?: string;
  special_abilities_json?: string;
  legendary_actions_json?: string;
  legendary_desc?: string;
  reactions_json?: string;
  document: number;
}

interface V2CreatureFields {
  name: string;
  document: string;
  size: string;
  type: string;
  alignment?: string;
  armor_class: number;
  armor_class_description?: string;
  hit_points: number;
  hit_dice: string;
  walking_speed?: number | null;
  flying_speed?: number | null;
  swimming_speed?: number | null;
  climbing_speed?: number | null;
  burrowing_speed?: number | null;
  hovering?: boolean;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  challenge_rating_decimal: string;
  languages?: string[];
  damage_vulnerabilities?: string[];
  damage_resistances?: string[];
  damage_immunities?: string[];
  condition_immunities?: string[];
}

interface V1SpellFields {
  name: string;
  desc: string;
  higher_level?: string;
  range: string;
  components: string;
  material?: string;
  ritual: 'yes' | 'no';
  duration: string;
  concentration: 'yes' | 'no';
  casting_time: string;
  level: string;
  level_int?: number;
  school: string;
  dnd_class: string;
  document: number;
}

interface V2SpellFields {
  name: string;
  document: string;
  level: number;
  school: string;
  casting_time: string;
  range_text?: string;
  verbal: boolean;
  somatic: boolean;
  material: boolean;
  material_description?: string;
  concentration: boolean;
  ritual: boolean;
  duration: string;
  description: string;
  higher_level_description?: string;
  classes?: string[];
}

// =============================================================================
// Document Mapping
// =============================================================================

/**
 * Map v1 document IDs to v2 document slugs
 * This would need to be populated from the actual database
 */
const DOCUMENT_ID_TO_SLUG: Record<number, string> = {
  // These are examples - actual IDs from open5e-api
  32: 'srd',
  1: 'wotc-srd',
  // Add more as needed
};

/**
 * Get document slug from v1 document ID
 */
function getDocumentSlug(documentId: number): string {
  return DOCUMENT_ID_TO_SLUG[documentId] || `doc-${documentId}`;
}

// =============================================================================
// Size Normalization
// =============================================================================

/**
 * Convert v1 size (capitalized) to v2 size (lowercase)
 */
function normalizeSize(size: string): string {
  return size.toLowerCase();
}

// =============================================================================
// Speed Conversion
// =============================================================================

interface SpeedObject {
  walk?: number;
  fly?: number;
  swim?: number;
  climb?: number;
  burrow?: number;
  hover?: boolean;
}

/**
 * Parse v1 speed_json into structured v2 speeds
 */
function parseSpeedJson(speedJson: string): {
  walking_speed?: number | null;
  flying_speed?: number | null;
  swimming_speed?: number | null;
  climbing_speed?: number | null;
  burrowing_speed?: number | null;
  hovering?: boolean;
} {
  try {
    const speed = JSON.parse(speedJson) as SpeedObject;
    return {
      walking_speed: speed.walk ?? null,
      flying_speed: speed.fly ?? null,
      swimming_speed: speed.swim ?? null,
      climbing_speed: speed.climb ?? null,
      burrowing_speed: speed.burrow ?? null,
      hovering: speed.hover ?? false
    };
  } catch {
    return {};
  }
}

// =============================================================================
// Challenge Rating Conversion
// =============================================================================

/**
 * Convert CR string to decimal format for v2
 * "1/8" -> "0.125", "1/4" -> "0.250", "1/2" -> "0.500", "10" -> "10.000"
 */
function crToDecimal(cr: string): string {
  const crMap: Record<string, string> = {
    '0': '0.000',
    '1/8': '0.125',
    '1/4': '0.250',
    '1/2': '0.500'
  };

  if (crMap[cr]) return crMap[cr];

  const num = parseFloat(cr);
  if (!isNaN(num)) {
    return num.toFixed(3);
  }

  return '0.000';
}

// =============================================================================
// Damage/Condition Parsing
// =============================================================================

/**
 * Parse comma-separated damage types into array
 */
function parseDamageTypes(damageString: string): string[] {
  if (!damageString || damageString.trim() === '') return [];

  return damageString
    .split(/[,;]/)
    .map(s => s.trim().toLowerCase())
    .filter(s => s.length > 0);
}

/**
 * Parse language string into array
 */
function parseLanguages(languageString: string): string[] {
  if (!languageString || languageString.trim() === '' || languageString === '--') {
    return [];
  }

  return languageString
    .split(/[,;]/)
    .map(s => s.trim().toLowerCase().replace(/\s+/g, '-'))
    .filter(s => s.length > 0 && s !== '--');
}

// =============================================================================
// Spell Level Parsing
// =============================================================================

/**
 * Parse v1 level string to v2 integer
 */
function parseSpellLevel(levelStr: string, levelInt?: number): number {
  if (levelInt !== undefined) return levelInt;

  if (levelStr.toLowerCase() === 'cantrip') return 0;

  const match = levelStr.match(/^(\d+)/);
  if (match) return parseInt(match[1], 10);

  return 0;
}

/**
 * Parse components string into boolean flags
 */
function parseComponents(components: string): {
  verbal: boolean;
  somatic: boolean;
  material: boolean;
} {
  const upper = components.toUpperCase();
  return {
    verbal: upper.includes('V'),
    somatic: upper.includes('S'),
    material: upper.includes('M')
  };
}

/**
 * Parse class list from comma-separated string
 */
function parseClasses(classString: string): string[] {
  if (!classString) return [];

  return classString
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(s => s.length > 0);
}

// =============================================================================
// Slug Generation
// =============================================================================

/**
 * Generate a URL-safe slug from a name
 */
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Generate v2 composite key: {document}_{slug}
 */
function generateV2Key(documentSlug: string, name: string): string {
  const slug = generateSlug(name);
  return `${documentSlug}_${slug}`;
}

// =============================================================================
// Monster Migration
// =============================================================================

export interface MigrationResult<T> {
  success: boolean;
  data?: T;
  warnings: string[];
  errors: string[];
}

/**
 * Convert a v1 monster to v2 creature format
 */
export function migrateMonsterV1ToV2(
  v1Monster: { model: string; pk: string; fields: V1MonsterFields }
): MigrationResult<{ model: string; pk: string; fields: V2CreatureFields }> {
  const warnings: string[] = [];
  const errors: string[] = [];

  try {
    const { fields } = v1Monster;
    const documentSlug = getDocumentSlug(fields.document);
    const pk = generateV2Key(documentSlug, fields.name);

    // Parse speed
    const speeds = parseSpeedJson(fields.speed_json);

    // Build v2 fields
    const v2Fields: V2CreatureFields = {
      name: fields.name,
      document: documentSlug,
      size: normalizeSize(fields.size),
      type: fields.type.toLowerCase(),
      alignment: fields.alignment,
      armor_class: fields.armor_class,
      armor_class_description: fields.armor_desc || undefined,
      hit_points: fields.hit_points,
      hit_dice: fields.hit_dice,
      ...speeds,
      strength: fields.strength,
      dexterity: fields.dexterity,
      constitution: fields.constitution,
      intelligence: fields.intelligence,
      wisdom: fields.wisdom,
      charisma: fields.charisma,
      challenge_rating_decimal: crToDecimal(fields.challenge_rating),
      languages: parseLanguages(fields.languages),
      damage_vulnerabilities: parseDamageTypes(fields.damage_vulnerabilities),
      damage_resistances: parseDamageTypes(fields.damage_resistances),
      damage_immunities: parseDamageTypes(fields.damage_immunities),
      condition_immunities: parseDamageTypes(fields.condition_immunities)
    };

    // Warnings for data that needs manual review
    if (fields.actions_json) {
      warnings.push('Actions need to be migrated to separate CreatureAction records');
    }
    if (fields.special_abilities_json) {
      warnings.push('Special abilities need to be migrated to separate CreatureTrait records');
    }
    if (fields.legendary_actions_json) {
      warnings.push('Legendary actions need to be migrated to separate CreatureAction records');
    }

    return {
      success: true,
      data: {
        model: 'api_v2.creature',
        pk,
        fields: v2Fields
      },
      warnings,
      errors
    };
  } catch (err) {
    errors.push(`Migration failed: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, warnings, errors };
  }
}

// =============================================================================
// Spell Migration
// =============================================================================

/**
 * Convert a v1 spell to v2 format
 */
export function migrateSpellV1ToV2(
  v1Spell: { model: string; pk: string; fields: V1SpellFields }
): MigrationResult<{ model: string; pk: string; fields: V2SpellFields }> {
  const warnings: string[] = [];
  const errors: string[] = [];

  try {
    const { fields } = v1Spell;
    const documentSlug = getDocumentSlug(fields.document);
    const pk = generateV2Key(documentSlug, fields.name);

    // Parse components
    const components = parseComponents(fields.components);

    // Build v2 fields
    const v2Fields: V2SpellFields = {
      name: fields.name,
      document: documentSlug,
      level: parseSpellLevel(fields.level, fields.level_int),
      school: fields.school.toLowerCase(),
      casting_time: fields.casting_time,
      range_text: fields.range,
      verbal: components.verbal,
      somatic: components.somatic,
      material: components.material,
      material_description: fields.material,
      concentration: fields.concentration === 'yes',
      ritual: fields.ritual === 'yes',
      duration: fields.duration,
      description: fields.desc,
      higher_level_description: fields.higher_level,
      classes: parseClasses(fields.dnd_class)
    };

    return {
      success: true,
      data: {
        model: 'api_v2.spell',
        pk,
        fields: v2Fields
      },
      warnings,
      errors
    };
  } catch (err) {
    errors.push(`Migration failed: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, warnings, errors };
  }
}

// =============================================================================
// Batch Migration
// =============================================================================

/**
 * Migrate an array of v1 fixtures to v2 format
 */
export function migrateFixtures(
  fixtures: Array<{ model: string; pk: string; fields: unknown }>
): {
  migrated: Array<{ model: string; pk: string; fields: unknown }>;
  skipped: Array<{ pk: string; reason: string }>;
  warnings: string[];
} {
  const migrated: Array<{ model: string; pk: string; fields: unknown }> = [];
  const skipped: Array<{ pk: string; reason: string }> = [];
  const allWarnings: string[] = [];

  for (const fixture of fixtures) {
    if (fixture.model === 'api.monster') {
      const result = migrateMonsterV1ToV2(fixture as any);
      if (result.success && result.data) {
        migrated.push(result.data);
        allWarnings.push(...result.warnings.map(w => `${fixture.pk}: ${w}`));
      } else {
        skipped.push({ pk: fixture.pk, reason: result.errors.join('; ') });
      }
    } else if (fixture.model === 'api.spell') {
      const result = migrateSpellV1ToV2(fixture as any);
      if (result.success && result.data) {
        migrated.push(result.data);
        allWarnings.push(...result.warnings.map(w => `${fixture.pk}: ${w}`));
      } else {
        skipped.push({ pk: fixture.pk, reason: result.errors.join('; ') });
      }
    } else {
      skipped.push({ pk: fixture.pk, reason: `Unsupported model: ${fixture.model}` });
    }
  }

  return { migrated, skipped, warnings: allWarnings };
}

// =============================================================================
// Export Summary
// =============================================================================

export {
  generateSlug,
  generateV2Key,
  crToDecimal,
  normalizeSize,
  parseSpeedJson,
  parseDamageTypes,
  parseLanguages,
  parseSpellLevel,
  parseComponents,
  parseClasses
};
