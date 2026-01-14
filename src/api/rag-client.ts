/**
 * Open5e RAG Developer Chatbot client
 * @module api/rag-client
 */

// =============================================================================
// Configuration
// =============================================================================

export const RAG_BASE_URL = 'https://open5e-rag-chatbot-production.up.railway.app';

// =============================================================================
// Types
// =============================================================================

export interface RagHealthResponse {
  status: string;
  timestamp: string;
  uptime?: number;
}

export interface RagStatsResponse {
  total_sources: number;
  total_chunks: number;
  embedding_model: string;
  vector_dimensions: number;
}

export interface RagSource {
  id: string;
  path: string;
  repo: string;
  github_url: string;
  chunk_count: number;
}

export interface RagSourcesResponse {
  sources: RagSource[];
  total: number;
}

export interface RagSearchResult {
  chunk_id: string;
  text: string;
  score: number;
  source: {
    path: string;
    repo: string;
    github_url: string;
  };
}

export interface RagSearchResponse {
  results: RagSearchResult[];
  query: string;
  mode: string;
  total: number;
}

export interface RagChunk {
  id: string;
  text: string;
  source: {
    path: string;
    repo: string;
    github_url: string;
  };
  metadata?: Record<string, unknown>;
}

export interface RagChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface RagChatResponse {
  response: string;
  citations: Array<{
    chunk_id: string;
    text: string;
    github_url: string;
  }>;
}

export interface RagError {
  category: 'rag';
  code: string;
  message: string;
  url?: string;
  recoverable: boolean;
}

// =============================================================================
// RAG Client Class
// =============================================================================

export class Open5eRagClient {
  private baseUrl: string;
  private timeout: number;

  constructor(baseUrl: string = RAG_BASE_URL, timeout: number = 30000) {
    this.baseUrl = baseUrl;
    this.timeout = timeout;
  }

  private async fetchWithTimeout(url: string, options?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...options?.headers
        }
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private createError(code: string, message: string, url?: string, recoverable = true): RagError {
    return {
      category: 'rag',
      code,
      message,
      url,
      recoverable
    };
  }

  // ===========================================================================
  // Public Methods
  // ===========================================================================

  /**
   * Health check endpoint
   */
  async health(): Promise<RagHealthResponse> {
    const url = `${this.baseUrl}/health`;

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        throw this.createError('RAG_HEALTH_ERROR', `Health check failed: ${response.status}`, url);
      }

      return await response.json() as RagHealthResponse;
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to connect to RAG service: ${(error as Error).message}`, url);
    }
  }

  /**
   * Get index statistics
   */
  async stats(): Promise<RagStatsResponse> {
    const url = `${this.baseUrl}/stats`;

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        throw this.createError('RAG_STATS_ERROR', `Stats request failed: ${response.status}`, url);
      }

      return await response.json() as RagStatsResponse;
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to get stats: ${(error as Error).message}`, url);
    }
  }

  /**
   * List all indexed sources
   */
  async sources(): Promise<RagSourcesResponse> {
    const url = `${this.baseUrl}/sources`;

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        throw this.createError('RAG_SOURCES_ERROR', `Sources request failed: ${response.status}`, url);
      }

      return await response.json() as RagSourcesResponse;
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to get sources: ${(error as Error).message}`, url);
    }
  }

  /**
   * Search the RAG index
   */
  async search(query: string, options?: {
    mode?: 'semantic' | 'keyword' | 'hybrid';
    top_k?: number;
  }): Promise<RagSearchResponse> {
    const url = `${this.baseUrl}/search`;

    try {
      const response = await this.fetchWithTimeout(url, {
        method: 'POST',
        body: JSON.stringify({
          query,
          mode: options?.mode ?? 'hybrid',
          top_k: options?.top_k ?? 10
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw this.createError('RAG_SEARCH_ERROR', `Search failed: ${response.status} - ${errorText}`, url);
      }

      return await response.json() as RagSearchResponse;
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to search: ${(error as Error).message}`, url);
    }
  }

  /**
   * Get a specific chunk by ID
   */
  async getChunk(chunkId: string): Promise<RagChunk> {
    const url = `${this.baseUrl}/chunks/${encodeURIComponent(chunkId)}`;

    try {
      const response = await this.fetchWithTimeout(url);

      if (!response.ok) {
        if (response.status === 404) {
          throw this.createError('RAG_CHUNK_NOT_FOUND', `Chunk not found: ${chunkId}`, url);
        }
        throw this.createError('RAG_CHUNK_ERROR', `Get chunk failed: ${response.status}`, url);
      }

      return await response.json() as RagChunk;
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to get chunk: ${(error as Error).message}`, url);
    }
  }

  /**
   * Chat with the RAG-powered LLM
   * Handles SSE (Server-Sent Events) streaming response
   */
  async chat(message: string, options?: {
    history?: RagChatMessage[];
    top_k?: number;
  }): Promise<RagChatResponse> {
    const url = `${this.baseUrl}/chat`;

    try {
      const response = await this.fetchWithTimeout(url, {
        method: 'POST',
        body: JSON.stringify({
          question: message,  // Server expects 'question', not 'message'
          history: options?.history ?? [],
          top_k: options?.top_k ?? 5
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw this.createError('RAG_CHAT_ERROR', `Chat failed: ${response.status} - ${errorText}`, url);
      }

      // Handle SSE streaming response
      const text = await response.text();
      return this.parseSSEResponse(text);
    } catch (error) {
      if ((error as RagError).category === 'rag') throw error;
      throw this.createError('RAG_CONNECTION_ERROR', `Failed to chat: ${(error as Error).message}`, url);
    }
  }

  /**
   * Parse SSE (Server-Sent Events) format into RagChatResponse
   * SSE format: "data: {...}\n\ndata: {...}\n\n"
   */
  private parseSSEResponse(sseText: string): RagChatResponse {
    const lines = sseText.split('\n');
    let responseText = '';
    let citations: RagChatResponse['citations'] = [];

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;

      const jsonStr = line.slice(6); // Remove "data: " prefix
      if (!jsonStr || jsonStr === '[DONE]') continue;

      try {
        const data = JSON.parse(jsonStr) as {
          type?: string;
          content?: string;
          chunk?: string;
          text?: string;
          citations?: RagChatResponse['citations'];
          response?: string;
        };

        // Handle different event types
        if (data.type === 'chunk' || data.type === 'content') {
          responseText += data.content ?? data.chunk ?? data.text ?? '';
        } else if (data.type === 'done' || data.type === 'complete' || data.type === 'end') {
          // Final event with citations
          if (data.citations) {
            citations = data.citations;
          }
          if (data.response) {
            responseText = data.response;
          }
        } else if (data.content || data.chunk || data.text) {
          // Fallback: accumulate any text content
          responseText += data.content ?? data.chunk ?? data.text ?? '';
        } else {
          // Handle events with response and/or citations but no explicit type
          if (data.response) {
            responseText = data.response;
          }
          if (data.citations) {
            citations = data.citations;
          }
        }
      } catch {
        // Skip malformed JSON lines
      }
    }

    return {
      response: responseText.trim(),
      citations
    };
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let ragClientInstance: Open5eRagClient | null = null;

/**
 * Get the shared RAG client instance
 */
export function getRagClient(baseUrl?: string): Open5eRagClient {
  if (!ragClientInstance || baseUrl) {
    ragClientInstance = new Open5eRagClient(baseUrl);
  }
  return ragClientInstance;
}

/**
 * Reset the client (for testing)
 */
export function resetRagClient(): void {
  ragClientInstance = null;
}
