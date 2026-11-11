import { describe, expect, it } from 'vitest';

import { isTrustedLocalMutation } from './local-origin';

describe('isTrustedLocalMutation', () => {
  it('accepts same-origin loopback requests', () => {
    expect(isTrustedLocalMutation('http://127.0.0.1:3000', '127.0.0.1:3000')).toBe(true);
    expect(isTrustedLocalMutation('http://localhost:3001', 'localhost:3001')).toBe(true);
  });

  it('rejects missing, cross-origin and network hosts', () => {
    expect(isTrustedLocalMutation(null, 'localhost:3000')).toBe(false);
    expect(isTrustedLocalMutation('https://example.com', 'localhost:3000')).toBe(false);
    expect(isTrustedLocalMutation('http://localhost:3000', '192.168.1.10:3000')).toBe(false);
  });
});
