/**
 * Data normalization and chunking for D&D 5e content
 * Patterns adopted from mnehmos.index-foundry.mcp
 * @module normalize
 */

import type { ResourceType } from './schema/index.js';
import type { DocumentChunk, DndChunkMetadata } from './types.js';
import {
  sha256,
  generateChunkId,
  normalizeText,
  normalizeDndText,
  estimateTokens,
  extractMonsterTags,
  extractSpellTags,
  now
} from './utils.js';

// =============================================================================
// Configuration
// =============================================================================

export interface ChunkingConfig {
  max_chunk_chars: number;       // Maximum characters per chunk
  min_chunk_chars: number;       // Minimum characters per chunk
  overlap_chars: number;         // Overlap between chunks
  create_parent_chunks: boolean; // Create parent chunks for hierarchy
  parent_context_chars: number;  // Characters to include from parent
}

const DEFAULT_CHUNKING_CONFIG: ChunkingConfig = {
  max_chunk_chars: 1500,
  min_chunk_chars: 100,
  overlap_chars: 100,
  create_parent_chunks: true,
  parent_context_chars: 200
};

// =============================================================================
// Hierarchical Chunking
// =============================================================================

/**
 * Hierarchical chunk result with parent-child relationships
 */
interface HierarchicalChunkResult {
  chunk_id: string;
  chunk_index: number;
  text: string;
  hierarchy_level: number;
  parent_id?: string;
  parent_context?: string;
  section?: string;
  byte_start: number;
  byte_end: number;
}

/**
 * Parse heading level from markdown-style heading
 * Returns null if not a heading
 */
function parseHeadingLevel(line: string): number | null {
  const match = line.match(/^(#{1,6})\s/);
  if (match) {
    return match[1].length;
  }
  return null;
}

/**
 * Detect section headers in D&D content
 * Handles both markdown and plain text patterns
 */
function detectSectionHeader(line: string): { level: number; title: string } | null {
  // Markdown headings
  const mdMatch = line.match(/^(#{1,6})\s+(.+)$/);
  if (mdMatch) {
    return { level: mdMatch[1].length, title: mdMatch[2].trim() };
  }

  // D&D section patterns (Actions, Legendary Actions, etc.)
  const dndSections = [
    'Actions', 'Bonus Actions', 'Reactions', 'Legendary Actions',
    'Lair Actions', 'Regional Effects', 'Traits', 'Special Abilities',
    'Innate Spellcasting', 'Spellcasting', 'At Higher Levels'
  ];

  for (const section of dndSections) {
    if (line.trim() === section || line.trim() === section + '.') {
      return { level: 2, title: section };
    }
  }

  return null;
}

/**
 * Perform hierarchical chunking with parent-child relationships
 * Preserves D&D stat block structure
 */
export function hierarchicalChunk(
  text: string,
  docId: string,
  config: Partial<ChunkingConfig> = {}
): HierarchicalChunkResult[] {
  const cfg = { ...DEFAULT_CHUNKING_CONFIG, ...config };
  const results: HierarchicalChunkResult[] = [];
  const parentStack: Array<{ id: string; context: string; level: number }> = [];

  const lines = text.split('\n');
  let currentContent = '';
  let currentSection: string | undefined;
  let currentLevel = 0;
  let byteOffset = 0;
  let chunkIndex = 0;

  const flushContent = () => {
    if (currentContent.trim().length < cfg.min_chunk_chars) return;

    const chunkId = generateChunkId(docId, byteOffset, byteOffset + currentContent.length);

    // Find parent at higher level
    let parentId: string | undefined;
    let parentContext: string | undefined;

    for (let level = currentLevel - 1; level >= 0; level--) {
      const parent = parentStack[level];
      if (parent) {
        parentId = parent.id;
        parentContext = parent.context.slice(0, cfg.parent_context_chars);
        break;
      }
    }

    results.push({
      chunk_id: chunkId,
      chunk_index: chunkIndex++,
      text: currentContent.trim(),
      hierarchy_level: currentLevel,
      parent_id: parentId,
      parent_context: parentContext,
      section: currentSection,
      byte_start: byteOffset,
      byte_end: byteOffset + currentContent.length
    });

    byteOffset += currentContent.length;
    currentContent = '';
  };

  for (const line of lines) {
    const header = detectSectionHeader(line);

    if (header) {
      // Flush previous content before starting new section
      flushContent();

      currentLevel = header.level;
      currentSection = header.title;

      // Register as parent for this level
      if (cfg.create_parent_chunks) {
        const parentChunkId = generateChunkId(docId, byteOffset, byteOffset + line.length);
        parentStack[currentLevel] = {
          id: parentChunkId,
          context: header.title,
          level: currentLevel
        };

        // Clear deeper levels
        for (let i = currentLevel + 1; i < parentStack.length; i++) {
          delete parentStack[i];
        }
      }
    }

    currentContent += line + '\n';

    // Split if exceeds max size
    if (currentContent.length > cfg.max_chunk_chars) {
      flushContent();
    }
  }

  // Flush remaining content
  flushContent();

  return results;
}

// =============================================================================
// Recursive Chunking with Overlap
// =============================================================================

/**
 * Split text using multiple separators, trying each in order
 * Preserves sentence boundaries when possible
 */
export function recursiveChunk(
  text: string,
  maxChars: number,
  minChars: number,
  overlap: number,
  separators: string[] = ['\n\n', '\n', '. ', ' ']
): string[] {
  if (text.length <= maxChars) {
    return [text];
  }

  for (const sep of separators) {
    const parts = text.split(sep);

    if (parts.length > 1) {
      const chunks: string[] = [];
      let current = '';

      for (const part of parts) {
        const candidate = current ? current + sep + part : part;

        if (candidate.length <= maxChars) {
          current = candidate;
        } else {
          if (current.length >= minChars) {
            chunks.push(current);
          }
          // If part itself is too long, recursively split it
          if (part.length > maxChars) {
            chunks.push(...recursiveChunk(part, maxChars, minChars, overlap, separators.slice(1)));
            current = '';
          } else {
            current = part;
          }
        }
      }

      if (current.length >= minChars) {
        chunks.push(current);
      }

      // Apply overlap
      if (overlap > 0 && chunks.length > 1) {
        const overlapped: string[] = [chunks[0]];
        for (let i = 1; i < chunks.length; i++) {
          const overlapText = chunks[i - 1].slice(-overlap);
          overlapped.push(overlapText + chunks[i]);
        }
        return overlapped;
      }

      return chunks;
    }
  }

  // Last resort: hard split at max chars
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += maxChars - overlap) {
    chunks.push(text.slice(i, i + maxChars));
  }
  return chunks;
}

// =============================================================================
// Monster Normalization
// =============================================================================

/**
 * Format a monster stat block as readable text
 */
export function formatMonsterStatBlock(monster: Record<string, unknown>): string {
  const lines: string[] = [];

  // Header
  lines.push(`# ${monster.name}`);
  lines.push(`*${monster.size} ${monster.type}${monster.subtype ? ` (${monster.subtype})` : ''}, ${monster.alignment}*`);
  lines.push('');

  // Defense
  lines.push(`**Armor Class** ${monster.armor_class}${monster.armor_desc ? ` (${monster.armor_desc})` : ''}`);
  lines.push(`**Hit Points** ${monster.hit_points} (${monster.hit_dice})`);

  // Speed
  const speed = monster.speed as Record<string, number> | undefined;
  if (speed) {
    const speedParts = Object.entries(speed)
      .filter(([_, v]) => v > 0)
      .map(([k, v]) => k === 'walk' ? `${v} ft.` : `${k} ${v} ft.`);
    lines.push(`**Speed** ${speedParts.join(', ')}`);
  }
  lines.push('');

  // Ability Scores
  const abilities = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
  const abilityLine = abilities.map(a => {
    const score = monster[a] as number;
    const mod = Math.floor((score - 10) / 2);
    const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
    return `${a.slice(0, 3).toUpperCase()} ${score} (${modStr})`;
  }).join(' | ');
  lines.push(abilityLine);
  lines.push('');

  // Saves, Skills, Senses, Languages
  if (monster.senses) lines.push(`**Senses** ${monster.senses}`);
  if (monster.languages) lines.push(`**Languages** ${monster.languages}`);
  lines.push(`**Challenge** ${monster.challenge_rating}`);
  lines.push('');

  // Special Abilities
  const specialAbilities = monster.special_abilities as Array<{ name: string; desc: string }> | undefined;
  if (specialAbilities?.length) {
    for (const ability of specialAbilities) {
      lines.push(`**${ability.name}.** ${ability.desc}`);
    }
    lines.push('');
  }

  // Actions
  const actions = monster.actions as Array<{ name: string; desc: string }> | undefined;
  if (actions?.length) {
    lines.push('## Actions');
    for (const action of actions) {
      lines.push(`**${action.name}.** ${action.desc}`);
    }
    lines.push('');
  }

  // Legendary Actions
  const legendaryActions = monster.legendary_actions as Array<{ name: string; desc: string }> | undefined;
  if (legendaryActions?.length) {
    lines.push('## Legendary Actions');
    if (monster.legendary_desc) {
      lines.push(monster.legendary_desc as string);
    }
    for (const action of legendaryActions) {
      lines.push(`**${action.name}.** ${action.desc}`);
    }
    lines.push('');
  }

  return normalizeDndText(lines.join('\n'));
}

/**
 * Create document chunks from a monster
 */
export function chunkMonster(
  monster: Record<string, unknown>,
  sourceUri: string,
  config: Partial<ChunkingConfig> = {}
): DocumentChunk[] {
  const fullText = formatMonsterStatBlock(monster);
  const docId = sha256(JSON.stringify(monster));
  const contentHash = sha256(fullText);

  const hierarchicalChunks = hierarchicalChunk(fullText, docId, config);

  const metadata: DndChunkMetadata = {
    entity_type: 'monsters',
    entity_slug: monster.slug as string,
    entity_name: monster.name as string,
    challenge_rating: monster.challenge_rating as string,
    document_slug: monster.document__slug as string,
    tags: extractMonsterTags({
      type: monster.type as string,
      subtype: monster.subtype as string,
      alignment: monster.alignment as string,
      environments: monster.environments as string[],
      cr: parseFloat(monster.challenge_rating as string) || 0
    })
  };

  return hierarchicalChunks.map(chunk => ({
    doc_id: docId,
    chunk_id: chunk.chunk_id,
    chunk_index: chunk.chunk_index,
    parent_id: chunk.parent_id,
    parent_context: chunk.parent_context,
    hierarchy_level: chunk.hierarchy_level,
    source: {
      type: 'open5e_api',
      uri: sourceUri,
      retrieved_at: now(),
      content_hash: contentHash
    },
    content: {
      text: chunk.text,
      text_hash: sha256(chunk.text),
      char_count: chunk.text.length,
      token_count_approx: estimateTokens(chunk.text)
    },
    position: {
      byte_start: chunk.byte_start,
      byte_end: chunk.byte_end,
      section: chunk.section
    },
    dnd_metadata: metadata
  }));
}

// =============================================================================
// Spell Normalization
// =============================================================================

/**
 * Format a spell as readable text
 */
export function formatSpellDescription(spell: Record<string, unknown>): string {
  const lines: string[] = [];

  // Header
  lines.push(`# ${spell.name}`);
  const levelText = spell.level === 0 ? 'cantrip' : `${spell.level}${ordinalSuffix(spell.level as number)}-level`;
  lines.push(`*${levelText} ${(spell.school as string).toLowerCase()}${spell.ritual ? ' (ritual)' : ''}*`);
  lines.push('');

  // Casting info
  lines.push(`**Casting Time:** ${spell.casting_time}`);
  lines.push(`**Range:** ${spell.range || spell.range_text || 'Self'}`);

  // Components
  const components: string[] = [];
  if (spell.verbal) components.push('V');
  if (spell.somatic) components.push('S');
  if (spell.material) {
    components.push(spell.material_specified ? `M (${spell.material_specified})` : 'M');
  }
  lines.push(`**Components:** ${components.join(', ')}`);

  lines.push(`**Duration:** ${spell.concentration ? 'Concentration, up to ' : ''}${spell.duration}`);
  lines.push('');

  // Description
  lines.push(spell.desc as string);

  // Higher Levels
  if (spell.higher_level) {
    lines.push('');
    lines.push(`**At Higher Levels.** ${spell.higher_level}`);
  }

  return normalizeDndText(lines.join('\n'));
}

function ordinalSuffix(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

/**
 * Create document chunks from a spell
 */
export function chunkSpell(
  spell: Record<string, unknown>,
  sourceUri: string,
  config: Partial<ChunkingConfig> = {}
): DocumentChunk[] {
  const fullText = formatSpellDescription(spell);
  const docId = sha256(JSON.stringify(spell));
  const contentHash = sha256(fullText);

  // Spells are usually short enough to be single chunks
  const chunks = recursiveChunk(
    fullText,
    config.max_chunk_chars ?? DEFAULT_CHUNKING_CONFIG.max_chunk_chars,
    config.min_chunk_chars ?? DEFAULT_CHUNKING_CONFIG.min_chunk_chars,
    config.overlap_chars ?? DEFAULT_CHUNKING_CONFIG.overlap_chars
  );

  const metadata: DndChunkMetadata = {
    entity_type: 'spells',
    entity_slug: spell.slug as string,
    entity_name: spell.name as string,
    spell_level: spell.level as number,
    school: spell.school as string,
    document_slug: spell.document__slug as string,
    tags: extractSpellTags({
      school: spell.school as string,
      level: spell.level as number,
      concentration: spell.concentration as boolean,
      ritual: spell.ritual as boolean,
      classes: spell.classes as string[],
      damage_types: spell.damage_types as string[]
    })
  };

  let byteOffset = 0;
  return chunks.map((text, index) => {
    const chunkId = generateChunkId(docId, byteOffset, byteOffset + text.length);
    const chunk: DocumentChunk = {
      doc_id: docId,
      chunk_id: chunkId,
      chunk_index: index,
      hierarchy_level: 0,
      source: {
        type: 'open5e_api',
        uri: sourceUri,
        retrieved_at: now(),
        content_hash: contentHash
      },
      content: {
        text,
        text_hash: sha256(text),
        char_count: text.length,
        token_count_approx: estimateTokens(text)
      },
      position: {
        byte_start: byteOffset,
        byte_end: byteOffset + text.length
      },
      dnd_metadata: metadata
    };
    byteOffset += text.length;
    return chunk;
  });
}

// =============================================================================
// Generic Normalization
// =============================================================================

/**
 * Normalize and chunk any D&D resource
 */
export function normalizeResource(
  resourceType: ResourceType,
  data: Record<string, unknown>,
  sourceUri: string,
  config: Partial<ChunkingConfig> = {}
): DocumentChunk[] {
  switch (resourceType) {
    case 'monsters':
      return chunkMonster(data, sourceUri, config);
    case 'spells':
      return chunkSpell(data, sourceUri, config);
    // Add more resource types as needed
    default:
      // Generic chunking for other types
      const text = JSON.stringify(data, null, 2);
      const docId = sha256(text);
      return [{
        doc_id: docId,
        chunk_id: generateChunkId(docId, 0, text.length),
        chunk_index: 0,
        hierarchy_level: 0,
        source: {
          type: 'open5e_api',
          uri: sourceUri,
          retrieved_at: now(),
          content_hash: sha256(text)
        },
        content: {
          text,
          text_hash: sha256(text),
          char_count: text.length,
          token_count_approx: estimateTokens(text)
        },
        position: {
          byte_start: 0,
          byte_end: text.length
        },
        dnd_metadata: {
          entity_type: resourceType,
          entity_slug: data.slug as string,
          entity_name: data.name as string,
          document_slug: data.document__slug as string,
          tags: []
        }
      }];
  }
}
