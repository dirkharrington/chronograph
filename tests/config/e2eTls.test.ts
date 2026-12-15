import { describe, expect, it } from 'vitest';
import { resolveE2eTls } from '../../config/e2eTls';

const CERT = 'CHRONOGRAPH_E2E_TLS_CERT';
const KEY = 'CHRONOGRAPH_E2E_TLS_KEY';

describe('resolveE2eTls', () => {
  it('is null when both are unset or empty', () => {
    expect(resolveE2eTls({})).toBeNull();
    expect(resolveE2eTls({ [CERT]: undefined, [KEY]: undefined })).toBeNull();
    expect(resolveE2eTls({ [CERT]: '', [KEY]: '' })).toBeNull();
  });

  it('returns both files when both are absolute', () => {
    expect(resolveE2eTls({ [CERT]: '/tmp/e2e/leaf.crt', [KEY]: '/tmp/e2e/leaf.key' })).toEqual({
      certFile: '/tmp/e2e/leaf.crt',
      keyFile: '/tmp/e2e/leaf.key',
    });
  });

  it.each([
    ['only the certificate', { [CERT]: '/secret/cert-path.crt' }],
    ['only the key', { [KEY]: '/secret/key-path.key' }],
    ['a certificate with an empty key', { [CERT]: '/secret/cert-path.crt', [KEY]: '' }],
    ['a relative certificate', { [CERT]: 'secret/cert-path.crt', [KEY]: '/secret/key-path.key' }],
    ['a relative key', { [CERT]: '/secret/cert-path.crt', [KEY]: 'secret/key-path.key' }],
  ])('throws for %s, naming both variables and no value', (_name, env) => {
    let message = '';
    try {
      resolveE2eTls(env);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(CERT);
    expect(message).toContain(KEY);
    expect(message).not.toContain('secret');
  });
});
