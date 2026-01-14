/**
 * Utility functions - hashing, JSONL, text normalization, errors
 * Patterns adopted from mnehmos.index-foundry.mcp
 * @module utils
 */

import { createHash } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

// =============================================================================
// Content Hashing (SHA256)
// =============================================================================

/**
 * Generate SHA256 hash of content
 * Used for: content deduplication, change detection, chunk IDs
 */
export function sha256(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Generate deterministic chunk ID from document + position
 */
export function generateChunkId(docId: string, byteStart: number, byteEnd: number): string {
  return sha256(`${docId}|${byteStart}|${byteEnd}`);
}

/**
 * Generate deterministic entity ID from resource type + slug
 */
export function generateEntityId(resourceType: string, slug: string): string {
  return sha256(`${resourceType}|${slug}`);
}

/**
 * Hash configuration object deterministically
 */
export function hashConfig(config: unknown): string {
  const stable = JSON.stringify(config, Object.keys(config as object).sort());
  return sha256(stable);
}

// =============================================================================
// Text Normalization
// =============================================================================

/**
 * Normalize text for consistent processing
 */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')     // CRLF → LF
    .replace(/\t/g, '    ')     // Tabs → 4 spaces
    .replace(/\u00A0/g, ' ')    // Non-breaking space → space
    .normalize('NFC');          // Unicode normalization
}

/**
 * Normalize D&D-specific text (stat blocks, descriptions)
 */
export function normalizeDndText(text: string): string {
  let normalized = normalizeText(text);

  // Standardize dice notation
  normalized = normalized.replace(/(\d+)\s*d\s*(\d+)/gi, '$1d$2');

  // Standardize ability abbreviations
  const abilityMap: Record<string, string> = {
    'str': 'Strength',
    'dex': 'Dexterity',
    'con': 'Constitution',
    'int': 'Intelligence',
    'wis': 'Wisdom',
    'cha': 'Charisma'
  };

  // Keep short forms but ensure consistent casing
  for (const [short, long] of Object.entries(abilityMap)) {
    normalized = normalized.replace(
      new RegExp(`\\b${short}\\b`, 'gi'),
      short.toUpperCase()
    );
  }

  return normalized;
}

/**
 * Estimate token count (rough approximation)
 * Rule of thumb: 1 token ≈ 4 characters for English
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Truncate text to max length with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

// =============================================================================
// JSONL (Newline-Delimited JSON)
// =============================================================================

/**
 * Append records to JSONL file
 * JSONL = one JSON object per line, great for streaming
 */
export async function appendJsonl(filePath: string, records: unknown[]): Promise<void> {
  const lines = records.map(r => JSON.stringify(r)).join('\n') + '\n';
  await fs.appendFile(filePath, lines, 'utf-8');
}

/**
 * Read JSONL file into array
 */
export async function readJsonl<T>(filePath: string): Promise<T[]> {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return content
      .split('\n')
      .filter(line => line.trim())
      .map(line => JSON.parse(line) as T);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Stream through JSONL file line by line (memory efficient)
 */
export async function* streamJsonl<T>(filePath: string): AsyncGenerator<T> {
  const content = await fs.readFile(filePath, 'utf-8');
  for (const line of content.split('\n')) {
    if (line.trim()) {
      yield JSON.parse(line) as T;
    }
  }
}

// =============================================================================
// Structured Error Handling
// =============================================================================

/**
 * Error codes for Open5e MCP operations
 */
export type ErrorCode =
  // API errors
  | 'API_NOT_FOUND'
  | 'API_RATE_LIMITED'
  | 'API_SERVER_ERROR'
  | 'API_TIMEOUT'
  | 'API_INVALID_RESPONSE'
  // Validation errors
  | 'INVALID_SLUG'
  | 'INVALID_RESOURCE_TYPE'
  | 'MISSING_REQUIRED_FIELD'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'OUT_OF_RANGE'
  // Contributor errors
  | 'SLUG_MUTATION_DETECTED'
  | 'SLUG_COLLISION'
  | 'DIFF_TOO_LARGE'
  | 'UNKNOWN_DOCUMENT'
  // Internal errors
  | 'CACHE_ERROR'
  | 'PARSE_ERROR'
  | 'INTERNAL_ERROR';

/**
 * Structured error response
 */
export interface ToolError {
  success: false;
  isError: true;
  code: ErrorCode;
  message: string;
  details?: unknown;
  recoverable: boolean;
  suggestion?: string;
}

/**
 * Create a structured tool error
 */
export function createToolError(
  code: ErrorCode,
  message: string,
  options?: {
    details?: unknown;
    recoverable?: boolean;
    suggestion?: string;
  }
): ToolError {
  return {
    success: false,
    isError: true,
    code,
    message,
    details: options?.details,
    recoverable: options?.recoverable ?? false,
    suggestion: options?.suggestion
  };
}

/**
 * Format a ToolError for MCP response
 */
export function formatToolError(error: ToolError): {
  content: Array<{ type: 'text'; text: string }>;
  isError: true;
} {
  const response: Record<string, unknown> = {
    error: error.message,
    code: error.code,
    recoverable: error.recoverable
  };

  if (error.suggestion) {
    response.suggestion = error.suggestion;
  }
  if (error.details !== undefined) {
    response.details = error.details;
  }

  return {
    content: [{
      type: 'text' as const,
      text: JSON.stringify(response, null, 2)
    }],
    isError: true
  };
}

/**
 * Type guard for ToolError
 */
export function isToolError(value: unknown): value is ToolError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isError' in value &&
    (value as ToolError).isError === true
  );
}

// =============================================================================
// File System Helpers
// =============================================================================

/**
 * Ensure directory exists
 */
export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

/**
 * Check if path exists
 */
export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Write JSON file with pretty formatting
 */
export async function writeJson(filePath: string, data: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

/**
 * Read JSON file
 */
export async function readJson<T>(filePath: string): Promise<T> {
  const content = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(content) as T;
}

// =============================================================================
// Timing Utilities
// =============================================================================

/**
 * Get current timestamp in ISO format
 */
export function now(): string {
  return new Date().toISOString();
}

/**
 * Measure execution time
 */
export async function withTiming<T>(
  fn: () => Promise<T>
): Promise<{ result: T; elapsed_ms: number }> {
  const start = Date.now();
  const result = await fn();
  return {
    result,
    elapsed_ms: Date.now() - start
  };
}

// =============================================================================
// D&D-Specific Utilities
// =============================================================================

/**
 * Parse challenge rating string to number
 * "1/4" -> 0.25, "1/2" -> 0.5, "3" -> 3
 */
export function parseChallengeRating(cr: string): number {
  if (cr === '1/8') return 0.125;
  if (cr === '1/4') return 0.25;
  if (cr === '1/2') return 0.5;
  return parseFloat(cr) || 0;
}

/**
 * Format challenge rating number to string
 * 0.25 -> "1/4", 0.5 -> "1/2", 3 -> "3"
 */
export function formatChallengeRating(cr: number): string {
  if (cr === 0.125) return '1/8';
  if (cr === 0.25) return '1/4';
  if (cr === 0.5) return '1/2';
  return String(cr);
}

/**
 * Calculate XP from challenge rating
 */
export function crToXp(cr: number): number {
  const xpByCr: Record<number, number> = {
    0: 10, 0.125: 25, 0.25: 50, 0.5: 100,
    1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800,
    6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
    11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000,
    16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000,
    21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000,
    26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000
  };
  return xpByCr[cr] ?? 0;
}

/**
 * Extract tags from monster data
 */
export function extractMonsterTags(monster: {
  type?: string;
  subtype?: string;
  alignment?: string;
  environments?: string[];
  cr?: number;
}): string[] {
  const tags: string[] = [];

  if (monster.type) tags.push(monster.type);
  if (monster.subtype) tags.push(monster.subtype);
  if (monster.alignment) {
    // Extract alignment components
    const alignParts = monster.alignment.toLowerCase().split(' ');
    tags.push(...alignParts.filter(p => p !== 'or'));
  }
  if (monster.environments) tags.push(...monster.environments);
  if (monster.cr !== undefined) {
    if (monster.cr >= 17) tags.push('legendary-tier');
    else if (monster.cr >= 10) tags.push('high-cr');
    else if (monster.cr >= 5) tags.push('mid-cr');
    else tags.push('low-cr');
  }

  return [...new Set(tags)]; // Deduplicate
}

/**
 * Extract tags from spell data
 */
export function extractSpellTags(spell: {
  school?: string;
  level?: number;
  concentration?: boolean;
  ritual?: boolean;
  classes?: string[];
  damage_types?: string[];
}): string[] {
  const tags: string[] = [];

  if (spell.school) tags.push(spell.school.toLowerCase());
  if (spell.level !== undefined) {
    tags.push(spell.level === 0 ? 'cantrip' : `level-${spell.level}`);
  }
  if (spell.concentration) tags.push('concentration');
  if (spell.ritual) tags.push('ritual');
  if (spell.classes) tags.push(...spell.classes.map(c => c.toLowerCase()));
  if (spell.damage_types) tags.push(...spell.damage_types);

  return [...new Set(tags)];
}
