import { describe, expect, it } from 'vitest';

import { maskTrPhone, redactTrMessage } from './trade-republic';

describe('Trade Republic legacy bridge safety helpers', () => {
  it('masks saved phone numbers before returning them to the UI', () => {
    expect(maskTrPhone('+33612345678')).toBe('+33••••5678');
    expect(maskTrPhone('0612345678')).toBe('06••••5678');
    expect(maskTrPhone(null)).toBeNull();
  });

  it('redacts sensitive pytr command values from messages', () => {
    const message =
      'failed --pin 1234 --code 9876 --waf-token token-value aws-waf-token=abcdef +33612345678';

    const redacted = redactTrMessage(message, ['+33612345678']);

    expect(redacted).toContain('--pin [secret]');
    expect(redacted).toContain('--code [secret]');
    expect(redacted).toContain('--waf-token [secret]');
    expect(redacted).toContain('aws-waf-token=[secret]');
    expect(redacted).not.toContain('1234');
    expect(redacted).not.toContain('9876');
    expect(redacted).not.toContain('token-value');
    expect(redacted).not.toContain('+33612345678');
  });
});
