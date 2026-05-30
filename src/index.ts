#!/usr/bin/env node
/**
 * Open5e MCP Server
 *
 * An MCP server for querying Open5e D&D 5e data with consumer and contributor workflows.
 * Every response includes frontend web URLs for human reference.
 *
 * @module mnehmos.open5e.mcp
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';

import { getApiClient, type ApiError } from './api/client.js';
import { getRagClient, type RagError, type RagChatMessage, RAG_BASE_URL } from './api/rag-client.js';
import { buildWebUrl, enrichWithWebUrl, enrichArrayWithWebUrls, getEndpointInfo, getApiVersion, getResourceSlug } from './api/urls.js';
import { getCache, CacheStore, TTL } from './cache/store.js';
import {
  ResourceTypeSchema,
  type ResourceType,
  SlugSchema,
  KNOWN_DOCUMENT_SLUGS,
  type Spell,
  type Monster,
  validateNewSpell,
  validateMonster
} from './schema/index.js';
import { normalizeResource, type ChunkingConfig } from './normalize.js';
import { generateSlug } from './contributor/index.js';

// =============================================================================
// Server Class
// =============================================================================

export class Open5eServer {
  private server: Server;
  private apiClient = getApiClient();
  private ragClient = getRagClient();
  private cache = getCache();

  constructor() {
    this.server = new Server(
      {
        name: 'mnehmos-open5e-mcp',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();

    // Error handling
    this.server.onerror = (error) => console.error('[Open5e MCP Error]', error);
    process.on('SIGINT', async () => {
      this.cache.stop();
      await this.server.close();
      process.exit(0);
    });
  }

  // ===========================================================================
  // Tool Registration
  // ===========================================================================

  private setupToolHandlers() {
    // List all available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        // Consumer Tools
        {
          name: 'search',
          description: 'Search across Open5e resources (spells, monsters, etc.) with filters. Returns results with frontend web URLs.',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Search text (required)',
              },
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters', 'classes', 'races', 'items', 'magicitems', 'feats', 'backgrounds', 'conditions'],
                description: 'Type of resource to search',
              },
              document_slug: {
                type: 'string',
                description: 'Filter by source book (e.g., "srd-2014", "tob")',
              },
              limit: {
                type: 'number',
                description: 'Max results (default: 20, max: 100)',
              },
              offset: {
                type: 'number',
                description: 'Pagination offset (default: 0)',
              },
            },
            required: ['query'],
          },
        },
        {
          name: 'get',
          description: 'Get a single resource by slug with full details and frontend web URL.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters', 'classes', 'races', 'items', 'magicitems', 'feats', 'backgrounds', 'conditions'],
                description: 'Type of resource (required)',
              },
              slug: {
                type: 'string',
                description: 'Unique identifier (e.g., "fireball", "adult-red-dragon")',
              },
            },
            required: ['resource_type', 'slug'],
          },
        },
        {
          name: 'list',
          description: 'List resources of a type with optional filters. All results include frontend web URLs.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters', 'classes', 'races', 'items', 'magicitems', 'feats', 'backgrounds', 'conditions'],
                description: 'Type of resource (required)',
              },
              document_slug: {
                type: 'string',
                description: 'Filter by source book',
              },
              level: {
                type: 'number',
                description: 'For spells: filter by spell level (0-9)',
              },
              school: {
                type: 'string',
                description: 'For spells: filter by school (Evocation, etc.)',
              },
              cr: {
                type: 'number',
                description: 'For monsters: filter by challenge rating',
              },
              type: {
                type: 'string',
                description: 'For monsters: filter by creature type',
              },
              limit: {
                type: 'number',
                description: 'Max results (default: 20, max: 100)',
              },
              offset: {
                type: 'number',
                description: 'Pagination offset',
              },
            },
            required: ['resource_type'],
          },
        },
        {
          name: 'batch_get',
          description: 'Retrieve multiple resources in a single call. Supports mixed resource types.',
          inputSchema: {
            type: 'object',
            properties: {
              requests: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    resource_type: {
                      type: 'string',
                      enum: ['spells', 'monsters', 'classes', 'races', 'items', 'magicitems', 'feats', 'backgrounds', 'conditions'],
                    },
                    slug: { type: 'string' },
                  },
                  required: ['resource_type', 'slug'],
                },
                description: 'Array of resource requests (max 50)',
              },
            },
            required: ['requests'],
          },
        },

        // Meta Tools
        {
          name: 'list_documents',
          description: 'List all available source documents (books) with their metadata and resource counts.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'list_endpoints',
          description: 'List all available API endpoints with their versions and URLs.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'health_check',
          description: 'Check API connectivity and cache status.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },

        // Contributor Tools
        {
          name: 'validate_entry',
          description: 'Validate a draft entry against the Open5e schema for its resource type.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters'],
                description: 'Type of resource to validate',
              },
              data: {
                type: 'object',
                description: 'Draft entry data to validate',
              },
              strict: {
                type: 'boolean',
                description: 'Fail on warnings (default: false)',
              },
            },
            required: ['resource_type', 'data'],
          },
        },
        {
          name: 'check_slug',
          description: 'Check if a slug exists, would collide, or has been modified from an existing entry.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters', 'classes', 'races', 'items', 'magicitems', 'feats', 'backgrounds', 'conditions'],
              },
              slug: {
                type: 'string',
                description: 'Slug to check',
              },
              original_slug: {
                type: 'string',
                description: 'Original slug if editing (to detect mutations)',
              },
              document_slug: {
                type: 'string',
                description: 'Source book context',
              },
            },
            required: ['resource_type', 'slug'],
          },
        },
        {
          name: 'diff',
          description: 'Compare a draft entry against the live API version.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters'],
              },
              slug: {
                type: 'string',
                description: 'Slug of resource to compare against',
              },
              draft: {
                type: 'object',
                description: 'Draft entry to compare',
              },
              ignore_fields: {
                type: 'array',
                items: { type: 'string' },
                description: 'Fields to exclude from diff',
              },
            },
            required: ['resource_type', 'slug', 'draft'],
          },
        },
        {
          name: 'normalize',
          description: 'Normalize markdown formatting and standardize field values. Also generates chunks for RAG indexing.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters'],
                description: 'Type of resource to normalize',
              },
              data: {
                type: 'object',
                description: 'Resource data to normalize',
              },
              options: {
                type: 'object',
                properties: {
                  fix_markdown: {
                    type: 'boolean',
                    description: 'Normalize markdown syntax (default: true)',
                  },
                  fix_whitespace: {
                    type: 'boolean',
                    description: 'Trim/normalize whitespace (default: true)',
                  },
                  standardize_names: {
                    type: 'boolean',
                    description: 'Capitalize names properly (default: false)',
                  },
                  generate_slug: {
                    type: 'boolean',
                    description: 'Generate slug from name if missing (default: false)',
                  },
                  generate_chunks: {
                    type: 'boolean',
                    description: 'Generate chunks for RAG indexing (default: false)',
                  },
                },
              },
            },
            required: ['resource_type', 'data'],
          },
        },
        {
          name: 'generate_pr_json',
          description: 'Generate PR-ready JSON output for a new or modified entry, suitable for submitting to open5e-api.',
          inputSchema: {
            type: 'object',
            properties: {
              resource_type: {
                type: 'string',
                enum: ['spells', 'monsters'],
                description: 'Type of resource',
              },
              data: {
                type: 'object',
                description: 'Resource data to format for PR',
              },
              document_slug: {
                type: 'string',
                description: 'Target source book (e.g., "srd-2014", "tob")',
              },
              operation: {
                type: 'string',
                enum: ['add', 'modify'],
                description: 'Whether adding new or modifying existing',
              },
            },
            required: ['resource_type', 'data', 'document_slug', 'operation'],
          },
        },

        // RAG Chatbot Tools
        {
          name: 'rag_health',
          description: 'Check the Open5e RAG Developer Chatbot service health.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'rag_stats',
          description: 'Get statistics about the Open5e RAG index (source count, chunk count, embedding model).',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'rag_sources',
          description: 'List all indexed sources in the RAG index with their GitHub URLs.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'rag_search',
          description: 'Search the Open5e developer documentation RAG index. Returns relevant code chunks with citations.',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Search query (required)',
              },
              mode: {
                type: 'string',
                enum: ['semantic', 'keyword', 'hybrid'],
                description: 'Search mode (default: hybrid)',
              },
              top_k: {
                type: 'number',
                description: 'Number of results to return (default: 10)',
              },
            },
            required: ['query'],
          },
        },
        {
          name: 'rag_chat',
          description: 'Chat with the Open5e RAG Developer Chatbot. Ask questions about Open5e API development and get answers with citations.',
          inputSchema: {
            type: 'object',
            properties: {
              message: {
                type: 'string',
                description: 'Your question or message (required)',
              },
              history: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    role: {
                      type: 'string',
                      enum: ['user', 'assistant', 'system'],
                    },
                    content: { type: 'string' },
                  },
                  required: ['role', 'content'],
                },
                description: 'Previous conversation history for context',
              },
              top_k: {
                type: 'number',
                description: 'Number of context chunks to retrieve (default: 5)',
              },
            },
            required: ['message'],
          },
        },
        {
          name: 'rag_chunk',
          description: 'Get a specific chunk from the RAG index by ID.',
          inputSchema: {
            type: 'object',
            properties: {
              chunk_id: {
                type: 'string',
                description: 'The chunk ID to retrieve (required)',
              },
            },
            required: ['chunk_id'],
          },
        },
      ],
    }));

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      try {
        const args = request.params.arguments as Record<string, unknown>;

        switch (request.params.name) {
          // Consumer Tools
          case 'search':
            return await this.handleSearch(args);
          case 'get':
            return await this.handleGet(args);
          case 'list':
            return await this.handleList(args);
          case 'batch_get':
            return await this.handleBatchGet(args);

          // Meta Tools
          case 'list_documents':
            return await this.handleListDocuments();
          case 'list_endpoints':
            return await this.handleListEndpoints();
          case 'health_check':
            return await this.handleHealthCheck();

          // Contributor Tools
          case 'validate_entry':
            return await this.handleValidateEntry(args);
          case 'check_slug':
            return await this.handleCheckSlug(args);
          case 'diff':
            return await this.handleDiff(args);
          case 'normalize':
            return await this.handleNormalize(args);
          case 'generate_pr_json':
            return await this.handleGeneratePrJson(args);

          // RAG Chatbot Tools
          case 'rag_health':
            return await this.handleRagHealth();
          case 'rag_stats':
            return await this.handleRagStats();
          case 'rag_sources':
            return await this.handleRagSources();
          case 'rag_search':
            return await this.handleRagSearch(args);
          case 'rag_chat':
            return await this.handleRagChat(args);
          case 'rag_chunk':
            return await this.handleRagChunk(args);

          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${request.params.name}`
            );
        }
      } catch (error) {
        return this.formatError(error);
      }
    });
  }

  // ===========================================================================
  // Consumer Tool Handlers
  // ===========================================================================

  private async handleSearch(args: Record<string, unknown>) {
    const query = args.query as string;
    const resourceType = (args.resource_type as ResourceType) ?? 'spells';
    const limit = Math.min((args.limit as number) ?? 20, 100);
    const offset = (args.offset as number) ?? 0;
    const apiVersion = getApiVersion(resourceType);

    const params: Record<string, string | number | undefined> = {
      limit,
      offset
    };

    // v1 API uses 'search' parameter, v2 uses 'name__icontains'
    if (apiVersion === 'v2') {
      params.name__icontains = query;
      // v2 uses 'document__key' instead of 'document__slug'
      if (args.document_slug) {
        params.document__key = args.document_slug as string;
      }
    } else {
      params.search = query;
      params.document__slug = args.document_slug as string | undefined;
    }

    const response = await this.apiClient.list<{ slug?: string; key?: string; name: string; desc?: string }>(
      resourceType,
      params
    );

    const results = enrichArrayWithWebUrls(response.results, resourceType).map(r => {
      // For v2 API, include the original 'key' which is needed for get()
      const result: Record<string, unknown> = {
        slug: r.slug,
        name: r.name,
        resource_type: resourceType,
        excerpt: (r as { desc?: string }).desc?.substring(0, 200) ?? '',
        web_url: r.web_url
      };
      // Include the original key for v2 resources (format: {document}_{slug})
      if ((r as { key?: string }).key) {
        result.key = (r as { key?: string }).key;
      }
      return result;
    });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          count: response.count,
          results,
          pagination: {
            limit,
            offset,
            next_offset: offset + limit < response.count ? offset + limit : null,
            has_more: offset + limit < response.count
          }
        }, null, 2)
      }]
    };
  }

  private async handleGet(args: Record<string, unknown>) {
    const resourceType = args.resource_type as ResourceType;
    const slug = args.slug as string;
    const apiVersion = getApiVersion(resourceType);

    // Validate slug format
    const slugResult = SlugSchema.safeParse(slug);
    if (!slugResult.success) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: 'Invalid slug format',
            details: slugResult.error.issues
          })
        }],
        isError: true
      };
    }

    // Check cache first
    const cacheKey = CacheStore.resourceKey(resourceType, slug);
    const cached = this.cache.get<{ slug: string; key?: string }>(cacheKey);
    if (cached) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            data: enrichWithWebUrl(cached, resourceType),
            metadata: {
              web_url: buildWebUrl(resourceType, getResourceSlug(cached) ?? slug),
              cached: true
            }
          }, null, 2)
        }]
      };
    }

    // For v2 API, if slug doesn't contain underscore, try common document prefixes
    let data: { slug?: string; key?: string; document__slug?: string } | null = null;
    let fetchedKey = slug;

    if (apiVersion === 'v2' && !slug.includes('_')) {
      // Try common document prefixes in order of likelihood
      const prefixes = ['srd-2014', 'srd-2024', 'bfrd', 'tob', 'tob2', 'tob3', 'a5e'];

      for (const prefix of prefixes) {
        const keyToTry = `${prefix}_${slug}`;
        try {
          data = await this.apiClient.get<{ slug?: string; key?: string; document__slug?: string }>(resourceType, keyToTry);
          fetchedKey = keyToTry;
          break; // Found it!
        } catch {
          // Try next prefix
        }
      }

      if (!data) {
        // Some v2 resources (e.g. core conditions) use bare keys without a document prefix.
        try {
          data = await this.apiClient.get<{ slug?: string; key?: string; document__slug?: string }>(resourceType, slug);
          fetchedKey = slug;
        } catch {
          return {
            content: [{
              type: 'text',
              text: JSON.stringify({
                error: 'Resource not found',
                message: `Could not find ${resourceType} with slug "${slug}". For v2 API resources, try the full key format: {document}_{slug}, or search/list first to get the exact key.`,
                suggestion: `Try using "srd-2014_${slug}", the bare slug "${slug}", or search for the resource first.`,
                example_keys: prefixes.slice(0, 3).map(p => `${p}_${slug}`)
              }, null, 2)
            }],
            isError: true
          };
        }
      }
    } else {
      // Direct fetch for v1 API or already-formatted v2 keys
      data = await this.apiClient.get<{ slug?: string; key?: string; document__slug?: string }>(resourceType, slug);
    }

    // Cache the result
    this.cache.set(cacheKey, data, TTL.RESOURCE_DATA);

    const enrichedData = enrichWithWebUrl(data as { slug?: string; key?: string }, resourceType);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          data: enrichedData,
          metadata: {
            web_url: buildWebUrl(resourceType, enrichedData.slug),
            document_slug: data.document__slug,
            key: fetchedKey !== slug ? fetchedKey : undefined
          }
        }, null, 2)
      }]
    };
  }

  private async handleList(args: Record<string, unknown>) {
    const resourceType = args.resource_type as ResourceType;
    const limit = Math.min((args.limit as number) ?? 20, 100);
    const offset = (args.offset as number) ?? 0;
    const apiVersion = getApiVersion(resourceType);

    const params: Record<string, string | number | undefined> = {
      limit,
      offset
    };

    // v2 uses 'document__key' instead of 'document__slug'
    if (args.document_slug) {
      if (apiVersion === 'v2') {
        params.document__key = args.document_slug as string;
      } else {
        params.document__slug = args.document_slug as string;
      }
    }

    // Add resource-specific filters
    if (resourceType === 'spells') {
      if (args.level !== undefined) params.level = args.level as number;
      if (args.school) params.school = args.school as string;
    }
    if (resourceType === 'monsters') {
      if (args.cr !== undefined) params.cr = args.cr as number;
      if (args.type) params.type = args.type as string;
    }

    const response = await this.apiClient.list<{ slug?: string; key?: string }>(resourceType, params);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          count: response.count,
          results: enrichArrayWithWebUrls(response.results, resourceType),
          pagination: {
            limit,
            offset,
            next_offset: offset + limit < response.count ? offset + limit : null,
            has_more: offset + limit < response.count
          }
        }, null, 2)
      }]
    };
  }

  private async handleBatchGet(args: Record<string, unknown>) {
    const rawRequests = args.requests as Array<{ resource_type: ResourceType; slug: string }>;

    if (rawRequests.length > 50) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: 'Batch size exceeds maximum (50)',
            provided: rawRequests.length
          })
        }],
        isError: true
      };
    }

    // Map snake_case to camelCase for internal API
    const requests = rawRequests.map(r => ({ resourceType: r.resource_type, slug: r.slug }));
    const start = Date.now();
    const results = await this.apiClient.batchGet<{ slug: string }>(requests);

    // Enrich successful results with web URLs
    const enrichedResults = results.map(r => ({
      ...r,
      web_url: r.success ? buildWebUrl(r.request.resourceType, r.request.slug) : undefined
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          summary: {
            total: requests.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            elapsed_ms: Date.now() - start
          },
          results: enrichedResults
        }, null, 2)
      }]
    };
  }

  // ===========================================================================
  // Meta Tool Handlers
  // ===========================================================================

  private async handleListDocuments() {
    const documents = KNOWN_DOCUMENT_SLUGS.map(slug => ({
      slug,
      web_url: `https://open5e.com/sources/${slug}`
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ documents }, null, 2)
      }]
    };
  }

  private async handleListEndpoints() {
    const endpoints = getEndpointInfo();

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ endpoints }, null, 2)
      }]
    };
  }

  private async handleHealthCheck() {
    const apiHealth = await this.apiClient.healthCheck();
    const cacheStats = this.cache.getStats();

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          api_reachable: apiHealth.reachable,
          api_latency_ms: apiHealth.latencyMs,
          cache_status: cacheStats,
          version: '0.1.0'
        }, null, 2)
      }]
    };
  }

  // ===========================================================================
  // Contributor Tool Handlers
  // ===========================================================================

  private async handleValidateEntry(args: Record<string, unknown>) {
    const resourceType = args.resource_type as 'spells' | 'monsters';
    const data = args.data as Record<string, unknown>;
    const strict = (args.strict as boolean) ?? false;

    let result;
    if (resourceType === 'spells') {
      result = validateNewSpell(data);
    } else if (resourceType === 'monsters') {
      result = validateMonster(data);
    } else {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: `Validation not yet implemented for ${resourceType}`
          })
        }],
        isError: true
      };
    }

    const valid = result.valid && (!strict || result.warnings.length === 0);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          valid,
          errors: result.errors,
          warnings: result.warnings,
          suggestions: 'suggestions' in result ? result.suggestions : []
        }, null, 2)
      }]
    };
  }

  private async handleCheckSlug(args: Record<string, unknown>) {
    const resourceType = args.resource_type as ResourceType;
    const slug = args.slug as string;
    const originalSlug = args.original_slug as string | undefined;

    // Check slug format
    const slugResult = SlugSchema.safeParse(slug);
    if (!slugResult.success) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            exists: false,
            is_mutation: false,
            collision_risk: 'none',
            format_error: slugResult.error.issues[0].message,
            suggestions: ['Use lowercase letters, numbers, and hyphens only']
          })
        }]
      };
    }

    // Check for mutation
    const isMutation = originalSlug !== undefined && originalSlug !== slug;

    // Check if slug exists
    let exists = false;
    let existingEntry = null;
    try {
      const data = await this.apiClient.get<{ name: string; document__slug: string }>(resourceType, slug);
      exists = true;
      existingEntry = {
        name: data.name,
        document_slug: data.document__slug,
        web_url: buildWebUrl(resourceType, slug)
      };
    } catch {
      // Not found is expected
    }

    const suggestions: string[] = [];
    if (isMutation) {
      suggestions.push(`WARNING: Changing slugs breaks external references. Original slug: '${originalSlug}'`);
      suggestions.push('If renaming is intentional, ensure all references are updated');
      suggestions.push('Consider keeping original slug and updating only the name field');
    }
    if (exists) {
      suggestions.push(`Slug '${slug}' already exists in ${existingEntry?.document_slug}`);
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          exists,
          is_mutation: isMutation,
          collision_risk: exists ? 'same_document' : 'none',
          existing_entry: existingEntry,
          suggestions
        }, null, 2)
      }]
    };
  }

  private async handleDiff(args: Record<string, unknown>) {
    const resourceType = args.resource_type as ResourceType;
    const slug = args.slug as string;
    const draft = args.draft as Record<string, unknown>;
    const ignoreFields = (args.ignore_fields as string[]) ?? ['document__url', 'document__license_url', 'url', 'key'];

    // Fetch live version
    let live: Record<string, unknown> | null = null;
    try {
      live = await this.apiClient.get<Record<string, unknown>>(resourceType, slug);
    } catch {
      // Not found
    }

    if (!live) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            has_changes: true,
            live_exists: false,
            changes: [{ path: '', type: 'added', draft_value: draft }],
            summary: 'New entry (does not exist in live API)'
          }, null, 2)
        }]
      };
    }

    // Compare fields
    const changes: Array<{ path: string; type: 'added' | 'removed' | 'modified'; live_value?: unknown; draft_value?: unknown }> = [];

    const allKeys = new Set([...Object.keys(live), ...Object.keys(draft)]);
    for (const key of allKeys) {
      if (ignoreFields.includes(key)) continue;

      const liveValue = live[key];
      const draftValue = draft[key];

      if (liveValue === undefined && draftValue !== undefined) {
        changes.push({ path: key, type: 'added', draft_value: draftValue });
      } else if (liveValue !== undefined && draftValue === undefined) {
        changes.push({ path: key, type: 'removed', live_value: liveValue });
      } else if (JSON.stringify(liveValue) !== JSON.stringify(draftValue)) {
        changes.push({ path: key, type: 'modified', live_value: liveValue, draft_value: draftValue });
      }
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          has_changes: changes.length > 0,
          live_exists: true,
          changes,
          summary: changes.length === 0
            ? 'No changes detected'
            : `${changes.length} field(s) changed: ${changes.map(c => c.path).join(', ')}`
        }, null, 2)
      }]
    };
  }

  private async handleNormalize(args: Record<string, unknown>) {
    const resourceType = args.resource_type as 'spells' | 'monsters';
    const data = args.data as Record<string, unknown>;
    const options = (args.options as Record<string, boolean>) ?? {};

    const fixMarkdown = options.fix_markdown ?? true;
    const fixWhitespace = options.fix_whitespace ?? true;
    const standardizeNames = options.standardize_names ?? false;
    const shouldGenerateSlug = options.generate_slug ?? false;
    const generateChunks = options.generate_chunks ?? false;

    const normalized = { ...data };
    const changesMade: Array<{ path: string; from: string; to: string; reason: string }> = [];

    // Generate slug if missing and requested
    if (shouldGenerateSlug && !normalized.slug && normalized.name) {
      const newSlug = generateSlug(normalized.name as string);
      changesMade.push({
        path: 'slug',
        from: '(missing)',
        to: newSlug,
        reason: 'Generated from name'
      });
      normalized.slug = newSlug;
    }

    // Fix whitespace in string fields
    if (fixWhitespace) {
      for (const [key, value] of Object.entries(normalized)) {
        if (typeof value === 'string') {
          const trimmed = value.trim().replace(/\s+/g, ' ');
          if (trimmed !== value) {
            changesMade.push({
              path: key,
              from: value.slice(0, 50) + (value.length > 50 ? '...' : ''),
              to: trimmed.slice(0, 50) + (trimmed.length > 50 ? '...' : ''),
              reason: 'Normalized whitespace'
            });
            normalized[key] = trimmed;
          }
        }
      }
    }

    // Fix markdown formatting
    if (fixMarkdown && normalized.desc) {
      let desc = normalized.desc as string;
      const original = desc;

      // Normalize bold/italic markdown
      desc = desc.replace(/\*\*\*(.+?)\*\*\*/g, '***$1***'); // Bold italic
      desc = desc.replace(/\*\*(.+?)\*\*/g, '**$1**'); // Bold
      desc = desc.replace(/\*(.+?)\*/g, '*$1*'); // Italic

      // Fix common markdown issues
      desc = desc.replace(/\n{3,}/g, '\n\n'); // Multiple newlines
      desc = desc.replace(/^\s+/gm, ''); // Leading whitespace on lines

      if (desc !== original) {
        changesMade.push({
          path: 'desc',
          from: '(markdown formatting issues)',
          to: '(normalized)',
          reason: 'Markdown formatting normalized'
        });
        normalized.desc = desc;
      }
    }

    // Standardize names
    if (standardizeNames && normalized.name) {
      const name = normalized.name as string;
      const standardized = name
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');

      if (standardized !== name) {
        changesMade.push({
          path: 'name',
          from: name,
          to: standardized,
          reason: 'Standardized capitalization'
        });
        normalized.name = standardized;
      }
    }

    // Generate chunks if requested
    let chunks = null;
    if (generateChunks && normalized.slug) {
      const sourceUri = `open5e://${resourceType}/${normalized.slug}`;
      chunks = normalizeResource(resourceType, normalized, sourceUri);
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          normalized,
          changes_made: changesMade,
          unchanged: changesMade.length === 0,
          chunks: chunks ? {
            count: chunks.length,
            data: chunks
          } : undefined
        }, null, 2)
      }]
    };
  }

  private async handleGeneratePrJson(args: Record<string, unknown>) {
    const resourceType = args.resource_type as 'spells' | 'monsters';
    const data = args.data as Record<string, unknown>;
    const documentSlug = args.document_slug as string;
    const operation = args.operation as 'add' | 'modify';

    // First validate the entry
    let validationResult;
    if (resourceType === 'spells') {
      validationResult = validateNewSpell(data);
    } else if (resourceType === 'monsters') {
      validationResult = validateMonster(data);
    } else {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: `PR generation not yet supported for ${resourceType}`
          })
        }],
        isError: true
      };
    }

    // Generate slug if missing
    const prData = { ...data };
    if (!prData.slug && prData.name) {
      prData.slug = generateSlug(prData.name as string);
    }

    // Ensure document slug is set
    prData.document__slug = documentSlug;

    // Determine file path in open5e-api repo
    const slug = prData.slug as string;
    const filePath = `data/${documentSlug}/${resourceType}/${slug}.json`;

    // Generate checklist based on operation and resource type
    const checklist: string[] = [
      `[ ] Verified ${operation === 'add' ? 'new entry' : 'modification'} is correct`,
      `[ ] Slug format follows conventions: \`${slug}\``,
      `[ ] Document slug is valid: \`${documentSlug}\``,
    ];

    if (resourceType === 'spells') {
      checklist.push(
        '[ ] Spell level is correct (0-9)',
        '[ ] Spell school is one of: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation',
        '[ ] Components (V, S, M) are accurately specified',
        '[ ] Duration and concentration are correct'
      );
    } else if (resourceType === 'monsters') {
      checklist.push(
        '[ ] Challenge rating matches hit points and damage output',
        '[ ] Ability scores are in valid range (1-30)',
        '[ ] Size is one of: Tiny, Small, Medium, Large, Huge, Gargantuan',
        '[ ] Actions and special abilities are formatted correctly'
      );
    }

    checklist.push(
      '[ ] Ran `pytest` to verify tests pass',
      '[ ] Reviewed with `diff` tool against live API (if modifying)'
    );

    // Format JSON output
    const jsonOutput = JSON.stringify(prData, null, 2);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          json_output: jsonOutput,
          file_path: filePath,
          validation: validationResult,
          operation,
          document_slug: documentSlug,
          web_url_preview: buildWebUrl(resourceType, slug),
          checklist
        }, null, 2)
      }]
    };
  }

  // ===========================================================================
  // RAG Chatbot Handlers
  // ===========================================================================

  private async handleRagHealth() {
    try {
      const health = await this.ragClient.health();
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            service: 'Open5e RAG Developer Chatbot',
            url: RAG_BASE_URL,
            healthy: true,
            ...health
          }, null, 2)
        }]
      };
    } catch (error) {
      const ragError = error as RagError;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            service: 'Open5e RAG Developer Chatbot',
            url: RAG_BASE_URL,
            healthy: false,
            error: ragError.message
          }, null, 2)
        }],
        isError: true
      };
    }
  }

  private async handleRagStats() {
    const stats = await this.ragClient.stats();
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          service: 'Open5e RAG Developer Chatbot',
          ...stats
        }, null, 2)
      }]
    };
  }

  private async handleRagSources() {
    const sources = await this.ragClient.sources();
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          service: 'Open5e RAG Developer Chatbot',
          ...sources
        }, null, 2)
      }]
    };
  }

  private async handleRagSearch(args: Record<string, unknown>) {
    const query = args.query as string;
    const mode = (args.mode as 'semantic' | 'keyword' | 'hybrid') ?? 'hybrid';
    const top_k = (args.top_k as number) ?? 10;

    const results = await this.ragClient.search(query, { mode, top_k });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          service: 'Open5e RAG Developer Chatbot',
          ...results
        }, null, 2)
      }]
    };
  }

  private async handleRagChat(args: Record<string, unknown>) {
    const message = args.message as string;
    const history = (args.history as RagChatMessage[]) ?? [];
    const top_k = (args.top_k as number) ?? 5;

    const response = await this.ragClient.chat(message, { history, top_k });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          service: 'Open5e RAG Developer Chatbot',
          ...response
        }, null, 2)
      }]
    };
  }

  private async handleRagChunk(args: Record<string, unknown>) {
    const chunkId = args.chunk_id as string;

    const chunk = await this.ragClient.getChunk(chunkId);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          service: 'Open5e RAG Developer Chatbot',
          ...chunk
        }, null, 2)
      }]
    };
  }

  // ===========================================================================
  // Error Handling
  // ===========================================================================

  private formatError(error: unknown) {
    if ((error as ApiError).category === 'api') {
      const apiError = error as ApiError;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: apiError.message,
            code: apiError.code,
            recoverable: apiError.recoverable,
            suggestion: apiError.suggestion
          })
        }],
        isError: true
      };
    }

    if ((error as RagError).category === 'rag') {
      const ragError = error as RagError;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: ragError.message,
            code: ragError.code,
            service: 'Open5e RAG Developer Chatbot',
            recoverable: ragError.recoverable
          })
        }],
        isError: true
      };
    }

    if (error instanceof McpError) {
      throw error;
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          error: error instanceof Error ? error.message : 'Unknown error',
          code: 'INTERNAL_ERROR'
        })
      }],
      isError: true
    };
  }

  // ===========================================================================
  // Server Lifecycle
  // ===========================================================================

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Open5e MCP server running on stdio');
  }
}

// =============================================================================
// Main Entry Point
// =============================================================================

const server = new Open5eServer();
server.run().catch(console.error);
