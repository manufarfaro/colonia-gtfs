import { describe, expect, it } from 'vitest';
import { SECURITY_HEADERS } from './security-headers';

describe('SECURITY_HEADERS', () => {
  it('pins the baseline header set and values', () => {
    expect(Object.fromEntries(SECURITY_HEADERS.map((h) => [h.key, h.value]))).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)',
      'Content-Security-Policy':
        "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
    });
  });

  it('does not restrict script sources (Google Maps loads cross-origin)', () => {
    const csp = SECURITY_HEADERS.find((h) => h.key === 'Content-Security-Policy');
    expect(csp?.value).not.toMatch(/script-src|default-src/);
  });
});
