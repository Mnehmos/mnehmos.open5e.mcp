/**
 * Integration tests for the get tool key resolution (v2 bare keys vs prefixed keys)
 */

import { describe, it, expect } from 'vitest';
import { Open5eServer } from '../../src/index.js';

const INTEGRATION_ENABLED = process.env.INTEGRATION_TESTS === 'true' || !process.env.CI;

describe.skipIf(!INTEGRATION_ENABLED)('get tool integration', () => {
  const server = new Open5eServer();

  async function callGet(resourceType: string, slug: string) {
    // handleGet is private; exercise the same code path the MCP tool uses.
    return (server as unknown as {
      handleGet: (args: Record<string, unknown>) => Promise<{
        isError?: boolean;
        content: Array<{ type: string; text: string }>;
      }>;
    }).handleGet({ resource_type: resourceType, slug });
  }

  it('should fetch core conditions by bare slug (no document prefix)', async () => {
    const result = await callGet('conditions', 'grappled');

    expect(result.isError).toBeFalsy();
    const parsed = JSON.parse(result.content[0].text) as {
      data: { key: string; name: string };
    };
    expect(parsed.data.key).toBe('grappled');
    expect(parsed.data.name).toBe('Grappled');
  });

  it('should still fetch prefixed v2 spells after document-prefix retry', async () => {
    const result = await callGet('spells', 'fireball');

    expect(result.isError).toBeFalsy();
    const parsed = JSON.parse(result.content[0].text) as {
      data: { name: string; key?: string };
    };
    expect(parsed.data.name).toBe('Fireball');
    expect(parsed.data.key ?? '').toContain('fireball');
  });
});
