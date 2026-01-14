/**
 * In-memory cache with TTL support
 * @module cache/store
 */

// =============================================================================
// Types
// =============================================================================

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

export interface CacheStats {
  entries: number;
  sizeBytes: number;
  oldestEntry: string | null;
  newestEntry: string | null;
}

export interface CacheConfig {
  defaultTtlMs: number;      // Default TTL in milliseconds
  maxEntries: number;        // Maximum number of entries
  cleanupIntervalMs: number; // Interval for cleanup of expired entries
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: CacheConfig = {
  defaultTtlMs: 15 * 60 * 1000,    // 15 minutes
  maxEntries: 1000,
  cleanupIntervalMs: 60 * 1000     // 1 minute
};

// =============================================================================
// TTL Presets
// =============================================================================

export const TTL = {
  DOCUMENT_INDEX: 60 * 60 * 1000,     // 1 hour - rarely changes
  RESOURCE_INDEX: 15 * 60 * 1000,     // 15 minutes
  RESOURCE_DATA: 15 * 60 * 1000,      // 15 minutes
  SEARCH_RESULTS: 5 * 60 * 1000,      // 5 minutes - can change more often
  CONTRIBUTOR: 0                       // Always fresh for contributor mode
} as const;

// =============================================================================
// Cache Store Class
// =============================================================================

export class CacheStore {
  private store = new Map<string, CacheEntry<unknown>>();
  private config: CacheConfig;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.startCleanupTimer();
  }

  // ===========================================================================
  // Core Operations
  // ===========================================================================

  /**
   * Get a value from cache
   * Returns null if not found or expired
   */
  get<T>(key: string): T | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;

    if (!entry) {
      return null;
    }

    // Check expiration
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.data;
  }

  /**
   * Get entry with metadata
   */
  getWithMeta<T>(key: string): CacheEntry<T> | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry;
  }

  /**
   * Set a value in cache
   */
  set<T>(key: string, data: T, ttlMs?: number): void {
    // Enforce max entries by removing oldest
    if (this.store.size >= this.config.maxEntries) {
      this.evictOldest();
    }

    const now = Date.now();
    const entry: CacheEntry<T> = {
      data,
      timestamp: now,
      expiresAt: now + (ttlMs ?? this.config.defaultTtlMs)
    };

    this.store.set(key, entry as CacheEntry<unknown>);
  }

  /**
   * Check if a key exists and is not expired
   */
  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }

    return true;
  }

  /**
   * Delete a specific key
   */
  delete(key: string): boolean {
    return this.store.delete(key);
  }

  /**
   * Invalidate keys matching a pattern
   * Pattern uses * as wildcard
   */
  invalidate(pattern: string): number {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    let count = 0;

    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
        count++;
      }
    }

    return count;
  }

  /**
   * Clear all entries
   */
  clear(): void {
    this.store.clear();
  }

  // ===========================================================================
  // Cache Key Helpers
  // ===========================================================================

  /**
   * Generate a cache key for a resource
   */
  static resourceKey(resourceType: string, slug: string): string {
    return `resource:${resourceType}:${slug}`;
  }

  /**
   * Generate a cache key for a list/search query
   */
  static listKey(resourceType: string, params: Record<string, unknown>): string {
    const sortedParams = Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${String(v)}`)
      .join('&');
    return `list:${resourceType}:${sortedParams}`;
  }

  /**
   * Generate a cache key for documents
   */
  static documentsKey(): string {
    return 'meta:documents';
  }

  // ===========================================================================
  // Statistics
  // ===========================================================================

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    let oldestEntry: string | null = null;
    let oldestTime = Infinity;
    let newestEntry: string | null = null;
    let newestTime = 0;

    for (const [key, entry] of this.store.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestEntry = key;
      }
      if (entry.timestamp > newestTime) {
        newestTime = entry.timestamp;
        newestEntry = key;
      }
    }

    // Rough size estimate
    const sizeBytes = JSON.stringify([...this.store.values()]).length;

    return {
      entries: this.store.size,
      sizeBytes,
      oldestEntry,
      newestEntry
    };
  }

  // ===========================================================================
  // Cleanup
  // ===========================================================================

  /**
   * Remove expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let count = 0;

    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
        count++;
      }
    }

    return count;
  }

  /**
   * Evict oldest entry to make room
   */
  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.store.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.store.delete(oldestKey);
    }
  }

  /**
   * Start automatic cleanup timer
   */
  private startCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }

    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupIntervalMs);

    // Don't prevent process exit
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  /**
   * Stop cleanup timer (for shutdown)
   */
  stop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let cacheInstance: CacheStore | null = null;

/**
 * Get the shared cache instance
 */
export function getCache(config?: Partial<CacheConfig>): CacheStore {
  if (!cacheInstance || config) {
    cacheInstance = new CacheStore(config);
  }
  return cacheInstance;
}

/**
 * Reset the cache (for testing)
 */
export function resetCache(): void {
  if (cacheInstance) {
    cacheInstance.stop();
    cacheInstance = null;
  }
}
