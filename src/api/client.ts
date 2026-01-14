/**
 * Open5e API client with caching and rate limiting
 * @module api/client
 */

import type { ResourceType } from '../schema/index.js';
import {
  buildApiUrl,
  buildApiUrlWithParams,
  buildApiEndpoint,
  getApiVersion
} from './urls.js';

// =============================================================================
// Types
// =============================================================================

export interface ApiClientConfig {
  timeout?: number;          // Request timeout in ms (default: 10000)
  userAgent?: string;        // User-Agent header
  rateLimitPerSecond?: number; // Max requests per second (default: 10)
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiError {
  category: 'api';
  code: string;
  message: string;
  status?: number;
  url?: string;
  recoverable: boolean;
  suggestion?: string;
}

// =============================================================================
// API Client Class
// =============================================================================

export class Open5eApiClient {
  private config: Required<ApiClientConfig>;
  private requestTimes: number[] = [];

  constructor(config: ApiClientConfig = {}) {
    this.config = {
      timeout: config.timeout ?? 10000,
      userAgent: config.userAgent ?? 'mnehmos.open5e.mcp/0.1.0',
      rateLimitPerSecond: config.rateLimitPerSecond ?? 10
    };
  }

  // ===========================================================================
  // Rate Limiting
  // ===========================================================================

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const windowStart = now - 1000;

    // Remove old request times
    this.requestTimes = this.requestTimes.filter(t => t > windowStart);

    if (this.requestTimes.length >= this.config.rateLimitPerSecond) {
      // Wait until oldest request falls outside window
      const waitTime = this.requestTimes[0] - windowStart + 10;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    this.requestTimes.push(Date.now());
  }

  // ===========================================================================
  // HTTP Helpers
  // ===========================================================================

  private async fetchWithTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      await this.enforceRateLimit();

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': this.config.userAgent
        },
        signal: controller.signal
      });

      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private handleError(error: unknown, url: string): never {
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw this.createApiError('API_TIMEOUT', 'Request timed out', url, true, 'Increase timeout or try again');
      }
      throw this.createApiError('API_ERROR', error.message, url, true);
    }
    throw this.createApiError('API_ERROR', 'Unknown error', url, false);
  }

  private createApiError(
    code: string,
    message: string,
    url?: string,
    recoverable: boolean = true,
    suggestion?: string
  ): ApiError {
    return {
      category: 'api',
      code,
      message,
      url,
      recoverable,
      suggestion
    };
  }

  // ===========================================================================
  // Public API Methods
  // ===========================================================================

  /**
   * Fetch a single resource by slug
   */
  async get<T>(resourceType: ResourceType, slug: string): Promise<T> {
    const url = buildApiUrl(resourceType, slug);

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        if (response.status === 404) {
          throw this.createApiError(
            'API_NOT_FOUND',
            `Resource not found: ${resourceType}/${slug}`,
            url,
            true,
            'Check slug spelling or try search'
          );
        }
        if (response.status === 429) {
          throw this.createApiError(
            'API_RATE_LIMITED',
            'Rate limit exceeded',
            url,
            true,
            'Wait and retry'
          );
        }
        if (response.status >= 500) {
          throw this.createApiError(
            'API_SERVER_ERROR',
            `Server error: ${response.status}`,
            url,
            true,
            'Try again later'
          );
        }
        throw this.createApiError(
          'API_ERROR',
          `HTTP ${response.status}: ${response.statusText}`,
          url,
          false
        );
      }

      return await response.json() as T;
    } catch (error) {
      if ((error as ApiError).category === 'api') {
        throw error;
      }
      this.handleError(error, url);
    }
  }

  /**
   * Fetch a paginated list of resources
   */
  async list<T>(
    resourceType: ResourceType,
    params: Record<string, string | number | boolean | undefined> = {}
  ): Promise<PaginatedResponse<T>> {
    const url = buildApiUrlWithParams(resourceType, params);

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        if (response.status === 429) {
          throw this.createApiError(
            'API_RATE_LIMITED',
            'Rate limit exceeded',
            url,
            true,
            'Wait and retry'
          );
        }
        if (response.status >= 500) {
          throw this.createApiError(
            'API_SERVER_ERROR',
            `Server error: ${response.status}`,
            url,
            true,
            'Try again later'
          );
        }
        throw this.createApiError(
          'API_ERROR',
          `HTTP ${response.status}: ${response.statusText}`,
          url,
          false
        );
      }

      return await response.json() as PaginatedResponse<T>;
    } catch (error) {
      if ((error as ApiError).category === 'api') {
        throw error;
      }
      this.handleError(error, url);
    }
  }

  /**
   * Search across a resource type
   */
  async search<T>(
    resourceType: ResourceType,
    query: string,
    params: Record<string, string | number | boolean | undefined> = {}
  ): Promise<PaginatedResponse<T>> {
    return this.list<T>(resourceType, {
      ...params,
      search: query
    });
  }

  /**
   * Batch fetch multiple resources
   */
  async batchGet<T>(
    requests: Array<{ resourceType: ResourceType; slug: string }>
  ): Promise<Array<{ request: { resourceType: ResourceType; slug: string }; success: boolean; data?: T; error?: string }>> {
    const results = await Promise.allSettled(
      requests.map(req => this.get<T>(req.resourceType, req.slug))
    );

    return results.map((result, index) => {
      const request = requests[index];
      if (result.status === 'fulfilled') {
        return {
          request,
          success: true,
          data: result.value
        };
      } else {
        const error = result.reason as ApiError;
        return {
          request,
          success: false,
          error: error.message
        };
      }
    });
  }

  /**
   * Health check - verify API is reachable
   */
  async healthCheck(): Promise<{
    reachable: boolean;
    latencyMs: number;
    version?: string;
  }> {
    const start = Date.now();

    try {
      const response = await this.fetchWithTimeout(buildApiEndpoint('spells') + '?limit=1');
      const latencyMs = Date.now() - start;

      return {
        reachable: response.ok,
        latencyMs,
        version: getApiVersion('spells')
      };
    } catch {
      return {
        reachable: false,
        latencyMs: Date.now() - start
      };
    }
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let clientInstance: Open5eApiClient | null = null;

/**
 * Get the shared API client instance
 */
export function getApiClient(config?: ApiClientConfig): Open5eApiClient {
  if (!clientInstance || config) {
    clientInstance = new Open5eApiClient(config);
  }
  return clientInstance;
}

/**
 * Reset the client (for testing)
 */
export function resetApiClient(): void {
  clientInstance = null;
}
