/**
 * Tests for URL building utilities
 */

import { describe, it, expect } from 'vitest';
import {
  buildApiUrl,
  buildApiEndpoint,
  buildApiUrlWithParams,
  buildWebUrl,
  buildDocumentUrl,
  buildFilteredListUrl,
  buildListUrl,
  enrichWithWebUrl,
  enrichArrayWithWebUrls,
  extractSlugFromApiUrl,
  extractResourceTypeFromUrl,
  getApiVersion,
  getEndpointInfo,
  OPEN5E_API_BASE,
  OPEN5E_WEB_BASE
} from '../../src/api/urls.js';

// =============================================================================
// Base URLs
// =============================================================================

describe('Base URLs', () => {
  it('should have correct API base', () => {
    expect(OPEN5E_API_BASE).toBe('https://api.open5e.com');
  });

  it('should have correct web base', () => {
    expect(OPEN5E_WEB_BASE).toBe('https://open5e.com');
  });
});

// =============================================================================
// API URL Building
// =============================================================================

describe('buildApiEndpoint', () => {
  it('should build v2 endpoint for spells', () => {
    expect(buildApiEndpoint('spells')).toBe('https://api.open5e.com/v2/spells/');
  });

  it('should build v1 endpoint for monsters', () => {
    expect(buildApiEndpoint('monsters')).toBe('https://api.open5e.com/v1/monsters/');
  });

  it('should build v2 endpoint for feats', () => {
    expect(buildApiEndpoint('feats')).toBe('https://api.open5e.com/v2/feats/');
  });
});

describe('buildApiUrl', () => {
  it('should build spell URL with slug', () => {
    expect(buildApiUrl('spells', 'fireball')).toBe(
      'https://api.open5e.com/v2/spells/fireball/'
    );
  });

  it('should build monster URL with slug', () => {
    expect(buildApiUrl('monsters', 'adult-red-dragon')).toBe(
      'https://api.open5e.com/v1/monsters/adult-red-dragon/'
    );
  });
});

describe('buildApiUrlWithParams', () => {
  it('should add query parameters', () => {
    const url = buildApiUrlWithParams('spells', { level: 3, limit: 10 });
    expect(url).toContain('level=3');
    expect(url).toContain('limit=10');
  });

  it('should skip undefined parameters', () => {
    const url = buildApiUrlWithParams('spells', { level: 3, school: undefined });
    expect(url).toContain('level=3');
    expect(url).not.toContain('school');
  });

  it('should handle boolean parameters', () => {
    const url = buildApiUrlWithParams('spells', { ritual: true });
    expect(url).toContain('ritual=true');
  });
});

describe('getApiVersion', () => {
  it('should return v2 for spells', () => {
    expect(getApiVersion('spells')).toBe('v2');
  });

  it('should return v1 for monsters', () => {
    expect(getApiVersion('monsters')).toBe('v1');
  });

  it('should return v2 for races', () => {
    expect(getApiVersion('races')).toBe('v2');
  });

  it('should return v1 for classes', () => {
    expect(getApiVersion('classes')).toBe('v1');
  });
});

// =============================================================================
// Frontend URL Building
// =============================================================================

describe('buildWebUrl', () => {
  it('should build spell web URL', () => {
    expect(buildWebUrl('spells', 'fireball')).toBe(
      'https://open5e.com/spells/fireball'
    );
  });

  it('should build monster web URL', () => {
    expect(buildWebUrl('monsters', 'adult-red-dragon')).toBe(
      'https://open5e.com/monsters/adult-red-dragon'
    );
  });

  it('should build magic item web URL', () => {
    expect(buildWebUrl('magicitems', 'vorpal-sword')).toBe(
      'https://open5e.com/magic-items/vorpal-sword'
    );
  });

  it('should build feat web URL', () => {
    expect(buildWebUrl('feats', 'alert')).toBe(
      'https://open5e.com/feats/alert'
    );
  });

  it('should build background web URL', () => {
    expect(buildWebUrl('backgrounds', 'acolyte')).toBe(
      'https://open5e.com/backgrounds/acolyte'
    );
  });
});

describe('buildDocumentUrl', () => {
  it('should build SRD document URL', () => {
    expect(buildDocumentUrl('srd-2014')).toBe(
      'https://open5e.com/sources/srd-2014'
    );
  });

  it('should build ToB document URL', () => {
    expect(buildDocumentUrl('tob')).toBe(
      'https://open5e.com/sources/tob'
    );
  });
});

describe('buildFilteredListUrl', () => {
  it('should build spells by class URL', () => {
    expect(buildFilteredListUrl('spells', 'class', 'wizard')).toBe(
      'https://open5e.com/spells/by-class/wizard'
    );
  });

  it('should build monsters by type URL', () => {
    expect(buildFilteredListUrl('monsters', 'type', 'dragon')).toBe(
      'https://open5e.com/monsters/by-type/dragon'
    );
  });
});

describe('buildListUrl', () => {
  it('should build spells list URL', () => {
    expect(buildListUrl('spells')).toBe('https://open5e.com/spells');
  });

  it('should build monsters list URL', () => {
    expect(buildListUrl('monsters')).toBe('https://open5e.com/monsters');
  });
});

// =============================================================================
// Response Enrichment
// =============================================================================

describe('enrichWithWebUrl', () => {
  it('should add web_url to resource', () => {
    const resource = { slug: 'fireball', name: 'Fireball' };
    const enriched = enrichWithWebUrl(resource, 'spells');

    expect(enriched.slug).toBe('fireball');
    expect(enriched.name).toBe('Fireball');
    expect(enriched.web_url).toBe('https://open5e.com/spells/fireball');
  });

  it('should preserve all original fields', () => {
    const resource = { slug: 'goblin', name: 'Goblin', cr: 0.25, type: 'humanoid' };
    const enriched = enrichWithWebUrl(resource, 'monsters');

    expect(enriched.slug).toBe('goblin');
    expect(enriched.name).toBe('Goblin');
    expect(enriched.cr).toBe(0.25);
    expect(enriched.type).toBe('humanoid');
    expect(enriched.web_url).toBe('https://open5e.com/monsters/goblin');
  });
});

describe('enrichArrayWithWebUrls', () => {
  it('should add web_url to all resources in array', () => {
    const resources = [
      { slug: 'fireball', name: 'Fireball' },
      { slug: 'lightning-bolt', name: 'Lightning Bolt' }
    ];
    const enriched = enrichArrayWithWebUrls(resources, 'spells');

    expect(enriched).toHaveLength(2);
    expect(enriched[0].web_url).toBe('https://open5e.com/spells/fireball');
    expect(enriched[1].web_url).toBe('https://open5e.com/spells/lightning-bolt');
  });

  it('should handle empty array', () => {
    const enriched = enrichArrayWithWebUrls([], 'spells');
    expect(enriched).toHaveLength(0);
  });
});

// =============================================================================
// URL Parsing
// =============================================================================

describe('extractSlugFromApiUrl', () => {
  it('should extract slug from spell URL', () => {
    expect(extractSlugFromApiUrl('https://api.open5e.com/v2/spells/fireball/')).toBe('fireball');
  });

  it('should extract slug from monster URL', () => {
    expect(extractSlugFromApiUrl('https://api.open5e.com/v1/monsters/adult-red-dragon/')).toBe('adult-red-dragon');
  });

  it('should handle URL without trailing slash', () => {
    expect(extractSlugFromApiUrl('https://api.open5e.com/v2/spells/fireball')).toBe('fireball');
  });

  it('should return null for invalid URL', () => {
    expect(extractSlugFromApiUrl('invalid')).toBe(null);
  });
});

describe('extractResourceTypeFromUrl', () => {
  it('should extract spells from URL', () => {
    expect(extractResourceTypeFromUrl('https://api.open5e.com/v2/spells/fireball/')).toBe('spells');
  });

  it('should extract monsters from URL', () => {
    expect(extractResourceTypeFromUrl('https://api.open5e.com/v1/monsters/goblin/')).toBe('monsters');
  });

  it('should return null for invalid URL', () => {
    expect(extractResourceTypeFromUrl('invalid')).toBe(null);
  });
});

// =============================================================================
// Endpoint Information
// =============================================================================

describe('getEndpointInfo', () => {
  it('should return info for all endpoints', () => {
    const info = getEndpointInfo();

    expect(info.length).toBeGreaterThan(0);

    // Check spells endpoint
    const spellsEndpoint = info.find(e => e.resource_type === 'spells');
    expect(spellsEndpoint).toBeDefined();
    expect(spellsEndpoint?.api_version).toBe('v2');
    expect(spellsEndpoint?.api_url).toBe('https://api.open5e.com/v2/spells/');
    expect(spellsEndpoint?.web_url).toBe('https://open5e.com/spells');
  });

  it('should include monsters endpoint', () => {
    const info = getEndpointInfo();
    const monstersEndpoint = info.find(e => e.resource_type === 'monsters');

    expect(monstersEndpoint).toBeDefined();
    expect(monstersEndpoint?.api_version).toBe('v1');
  });
});
