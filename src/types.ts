/**
 * Core TypeScript types for Open5e MCP
 * Patterns adopted from mnehmos.index-foundry.mcp
 * @module types
 */

import type { ResourceType } from './schema/index.js';

// =============================================================================
// Document Chunks (for RAG/indexing)
// =============================================================================

/**
 * Source metadata for a chunk
 */
export interface ChunkSource {
  type: 'open5e_api' | 'open5e_web' | 'local_json';
  uri: string;
  retrieved_at: string;  // ISO8601
  content_hash: string;  // SHA256
}

/**
 * Content data for a chunk
 */
export interface ChunkContent {
  text: string;
  text_hash: string;     // SHA256 of text
  char_count: number;
  token_count_approx: number;
}

/**
 * Position metadata for a chunk
 */
export interface ChunkPosition {
  byte_start: number;
  byte_end: number;
  section?: string;      // e.g., "Actions", "Legendary Actions"
}

/**
 * D&D-specific metadata for a chunk
 */
export interface DndChunkMetadata {
  entity_type: ResourceType;
  entity_slug: string;
  entity_name: string;

  // Type-specific fields
  challenge_rating?: string;
  spell_level?: number;
  school?: string;
  item_rarity?: string;
  class_name?: string;

  // Common
  document_slug: string;
  tags: string[];
}

/**
 * Complete document chunk with hierarchical support
 */
export interface DocumentChunk {
  doc_id: string;              // SHA256 of source content
  chunk_id: string;            // SHA256(doc_id + byte_offset)
  chunk_index: number;

  // Hierarchical relationships
  parent_id?: string;          // References parent chunk
  parent_context?: string;     // Inherited context text
  hierarchy_level: number;     // 0=root, 1=section, 2=subsection

  source: ChunkSource;
  content: ChunkContent;
  position: ChunkPosition;
  dnd_metadata: DndChunkMetadata;
}

// =============================================================================
// Run Management
// =============================================================================

/**
 * Phase status for a run
 */
export type PhaseStatus = 'pending' | 'running' | 'completed' | 'failed';

/**
 * Run status
 */
export type RunStatus = 'running' | 'completed' | 'failed';

/**
 * Phase manifest tracking
 */
export interface PhaseManifest {
  started_at: string;
  completed_at?: string;
  status: PhaseStatus;

  inputs: {
    count: number;
    hashes: string[];
  };

  outputs: {
    count: number;
    hashes: string[];
  };

  errors: Array<{
    code: string;
    message: string;
    timestamp: string;
  }>;
}

/**
 * Complete run manifest for audit trail
 */
export interface RunManifest {
  run_id: string;
  created_at: string;
  completed_at?: string;
  status: RunStatus;

  config_hash: string;

  phases: {
    fetch?: PhaseManifest;
    normalize?: PhaseManifest;
    index?: PhaseManifest;
  };

  totals: {
    entities_fetched: number;
    chunks_created: number;
    errors_encountered: number;
  };

  timing: {
    total_duration_ms: number;
    phase_durations: Record<string, number>;
  };
}

// =============================================================================
// API Response Types
// =============================================================================

/**
 * Paginated response from Open5e API
 */
export interface PaginatedApiResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/**
 * Enriched response with web URL
 */
export interface EnrichedResource<T> {
  data: T & { web_url: string };
  metadata: {
    api_url: string;
    web_url: string;
    document: {
      slug: string;
      title?: string;
      license?: string;
    };
    cached?: boolean;
    cached_at?: string;
  };
}

/**
 * Batch operation result
 */
export interface BatchResult<T> {
  summary: {
    total: number;
    successful: number;
    failed: number;
    elapsed_ms: number;
  };
  results: Array<{
    request: { resource_type: ResourceType; slug: string };
    success: boolean;
    data?: T;
    error?: string;
    web_url?: string;
  }>;
}

/**
 * Search result item
 */
export interface SearchResultItem {
  slug: string;
  name: string;
  resource_type: ResourceType;
  document_slug: string;
  excerpt: string;
  api_url: string;
  web_url: string;
}

/**
 * Search response
 */
export interface SearchResponse {
  count: number;
  results: SearchResultItem[];
  pagination: {
    limit: number;
    offset: number;
    next_offset: number | null;
    has_more: boolean;
  };
}

// =============================================================================
// Contributor Types
// =============================================================================

/**
 * Validation error detail
 */
export interface ValidationError {
  path: string;
  message: string;
  code: string;
}

/**
 * Validation warning detail
 */
export interface ValidationWarning {
  path: string;
  message: string;
}

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  suggestions: string[];
}

/**
 * Diff change entry
 */
export interface DiffChange {
  path: string;
  type: 'added' | 'removed' | 'modified';
  live_value?: unknown;
  draft_value?: unknown;
}

/**
 * Diff result
 */
export interface DiffResult {
  has_changes: boolean;
  live_exists: boolean;
  changes: DiffChange[];
  summary: string;
  approval_test_impact?: {
    files_affected: string[];
    prediction: 'safe' | 'needs_review' | 'breaking';
  };
}

/**
 * Slug check result
 */
export interface SlugCheckResult {
  exists: boolean;
  is_mutation: boolean;
  collision_risk: 'none' | 'same_document' | 'other_document';
  format_valid: boolean;
  format_error?: string;
  existing_entry?: {
    name: string;
    document_slug: string;
    web_url: string;
  };
  suggestions: string[];
}

// =============================================================================
// Configuration Types
// =============================================================================

/**
 * API client configuration
 */
export interface ApiClientConfig {
  timeout_ms: number;
  rate_limit_per_second: number;
  user_agent: string;
  retry_count: number;
  retry_delay_ms: number;
}

/**
 * Cache configuration
 */
export interface CacheConfig {
  default_ttl_ms: number;
  max_entries: number;
  cleanup_interval_ms: number;
}

/**
 * Server configuration
 */
export interface ServerConfig {
  api: ApiClientConfig;
  cache: CacheConfig;
  runs_dir: string;
}

// =============================================================================
// Tool Input/Output Types
// =============================================================================

/**
 * Search tool input
 */
export interface SearchInput {
  query: string;
  resource_type?: ResourceType;
  document_slug?: string;
  limit?: number;
  offset?: number;
}

/**
 * Get tool input
 */
export interface GetInput {
  resource_type: ResourceType;
  slug: string;
  document_slug?: string;
}

/**
 * List tool input
 */
export interface ListInput {
  resource_type: ResourceType;
  document_slug?: string;
  filters?: Record<string, string | number | boolean>;
  limit?: number;
  offset?: number;
}

/**
 * Batch get tool input
 */
export interface BatchGetInput {
  requests: Array<{
    resource_type: ResourceType;
    slug: string;
  }>;
}

/**
 * Validate entry tool input
 */
export interface ValidateEntryInput {
  resource_type: ResourceType;
  data: Record<string, unknown>;
  strict?: boolean;
}

/**
 * Check slug tool input
 */
export interface CheckSlugInput {
  resource_type: ResourceType;
  slug: string;
  original_slug?: string;
  document_slug?: string;
}

/**
 * Diff tool input
 */
export interface DiffInput {
  resource_type: ResourceType;
  slug: string;
  draft: Record<string, unknown>;
  ignore_fields?: string[];
}

// =============================================================================
// Health Check Types
// =============================================================================

/**
 * API health status
 */
export interface ApiHealth {
  reachable: boolean;
  latency_ms: number;
  version?: string;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  entries: number;
  size_bytes: number;
  oldest_entry: string | null;
  newest_entry: string | null;
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  api: ApiHealth;
  cache: CacheStats;
  server_version: string;
  timestamp: string;
}
