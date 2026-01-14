/**
 * Tests for RAG client
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  Open5eRagClient,
  getRagClient,
  resetRagClient,
  RAG_BASE_URL,
  type RagHealthResponse,
  type RagStatsResponse,
  type RagSourcesResponse,
  type RagSearchResponse,
  type RagChunk,
  type RagChatResponse
} from '../../src/api/rag-client.js';

describe('Open5eRagClient', () => {
  let client: Open5eRagClient;
  const mockFetch = vi.fn();

  beforeEach(() => {
    client = new Open5eRagClient();
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('RAG_BASE_URL', () => {
    it('should be the correct production URL', () => {
      expect(RAG_BASE_URL).toBe('https://open5e-rag-chatbot-production.up.railway.app');
    });
  });

  describe('health', () => {
    it('should return health status on success', async () => {
      const mockResponse: RagHealthResponse = {
        status: 'healthy',
        timestamp: '2024-01-15T10:00:00Z',
        uptime: 3600
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await client.health();

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/health`,
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          })
        })
      );
    });

    it('should throw error on non-OK response', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 503
      });

      await expect(client.health()).rejects.toMatchObject({
        category: 'rag',
        code: 'RAG_HEALTH_ERROR'
      });
    });

    it('should throw connection error on fetch failure', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(client.health()).rejects.toMatchObject({
        category: 'rag',
        code: 'RAG_CONNECTION_ERROR'
      });
    });
  });

  describe('stats', () => {
    it('should return index statistics', async () => {
      const mockResponse: RagStatsResponse = {
        total_sources: 42,
        total_chunks: 1500,
        embedding_model: 'text-embedding-3-small',
        vector_dimensions: 1536
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await client.stats();

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/stats`,
        expect.any(Object)
      );
    });
  });

  describe('sources', () => {
    it('should return indexed sources', async () => {
      const mockResponse: RagSourcesResponse = {
        sources: [
          {
            id: 'src-1',
            path: 'src/index.ts',
            repo: 'open5e-api',
            github_url: 'https://github.com/open5e/open5e-api/blob/main/src/index.ts',
            chunk_count: 10
          }
        ],
        total: 1
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await client.sources();

      expect(result.sources).toHaveLength(1);
      expect(result.sources[0].path).toBe('src/index.ts');
    });
  });

  describe('search', () => {
    it('should search with default options', async () => {
      const mockResponse: RagSearchResponse = {
        results: [
          {
            chunk_id: 'chunk-1',
            text: 'Some code snippet...',
            score: 0.95,
            source: {
              path: 'src/models/spell.py',
              repo: 'open5e-api',
              github_url: 'https://github.com/open5e/open5e-api/blob/main/src/models/spell.py'
            }
          }
        ],
        query: 'spell model',
        mode: 'hybrid',
        total: 1
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await client.search('spell model');

      expect(result.results).toHaveLength(1);
      expect(result.query).toBe('spell model');

      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/search`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            query: 'spell model',
            mode: 'hybrid',
            top_k: 10
          })
        })
      );
    });

    it('should search with custom options', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [], query: 'test', mode: 'semantic', total: 0 })
      });

      await client.search('test', { mode: 'semantic', top_k: 5 });

      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/search`,
        expect.objectContaining({
          body: JSON.stringify({
            query: 'test',
            mode: 'semantic',
            top_k: 5
          })
        })
      );
    });
  });

  describe('getChunk', () => {
    it('should get chunk by ID', async () => {
      const mockResponse: RagChunk = {
        id: 'chunk-123',
        text: 'class Spell(models.Model):...',
        source: {
          path: 'src/models/spell.py',
          repo: 'open5e-api',
          github_url: 'https://github.com/open5e/open5e-api/blob/main/src/models/spell.py'
        }
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const result = await client.getChunk('chunk-123');

      expect(result.id).toBe('chunk-123');
      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/chunks/chunk-123`,
        expect.any(Object)
      );
    });

    it('should return not found error for missing chunk', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404
      });

      await expect(client.getChunk('nonexistent')).rejects.toMatchObject({
        category: 'rag',
        code: 'RAG_CHUNK_NOT_FOUND'
      });
    });
  });

  describe('chat', () => {
    it('should send chat message and parse SSE response', async () => {
      // SSE format: "data: {...}\n\ndata: {...}\n\n"
      const sseResponse = `data: {"type":"chunk","content":"The spell model "}
data: {"type":"chunk","content":"is defined in..."}
data: {"type":"done","citations":[{"chunk_id":"chunk-1","text":"class Spell...","github_url":"https://github.com/open5e/open5e-api/blob/main/src/models/spell.py"}]}
`;

      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(sseResponse)
      });

      const result = await client.chat('How is the spell model defined?');

      expect(result.response).toContain('spell model');
      expect(result.citations).toHaveLength(1);
      expect(result.citations[0].chunk_id).toBe('chunk-1');

      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/chat`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            question: 'How is the spell model defined?',  // Server expects 'question'
            history: [],
            top_k: 5
          })
        })
      );
    });

    it('should include conversation history', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve('data: {"type":"done","response":"Response","citations":[]}\n')
      });

      await client.chat('Follow up question', {
        history: [
          { role: 'user', content: 'First question' },
          { role: 'assistant', content: 'First answer' }
        ]
      });

      expect(mockFetch).toHaveBeenCalledWith(
        `${RAG_BASE_URL}/chat`,
        expect.objectContaining({
          body: JSON.stringify({
            question: 'Follow up question',  // Server expects 'question'
            history: [
              { role: 'user', content: 'First question' },
              { role: 'assistant', content: 'First answer' }
            ],
            top_k: 5
          })
        })
      );
    });

    it('should handle various SSE formats', async () => {
      // Test direct response format
      const sseResponse = `data: {"response":"Direct answer","citations":[]}
`;
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(sseResponse)
      });

      const result = await client.chat('Test question');
      expect(result.response).toBe('Direct answer');
    });
  });
});

describe('getRagClient', () => {
  beforeEach(() => {
    resetRagClient();
  });

  it('should return singleton instance', () => {
    const client1 = getRagClient();
    const client2 = getRagClient();

    expect(client1).toBe(client2);
  });

  it('should create new instance with custom URL', () => {
    const client1 = getRagClient();
    const client2 = getRagClient('http://localhost:8080');

    expect(client1).not.toBe(client2);
  });
});
