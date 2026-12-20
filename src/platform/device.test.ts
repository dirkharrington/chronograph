import { describe, expect, it } from 'vitest';
import { detectDevice } from './device';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Mobile Safari/537.36';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0';

describe('detectDevice', () => {
  it.each([
    ['iPhone Safari', IPHONE_SAFARI, 'iPhone', 5, { appleTouch: true, mobile: true }],
    ['iPhone Chrome', IPHONE_CHROME, 'iPhone', 5, { appleTouch: true, mobile: true }],
    // iPadOS Safari sends a Macintosh user agent here; only the touch points tell it from a Mac.
    ['iPadOS desktop mode', MAC, 'MacIntel', 5, { appleTouch: true, mobile: true }],
    ['a Mac (positive control)', MAC, 'MacIntel', 0, { appleTouch: false, mobile: false }],
    ['Android Chrome', ANDROID, 'Linux armv81', 5, { appleTouch: false, mobile: true }],
    ['desktop Chrome', WINDOWS_CHROME, 'Win32', 0, { appleTouch: false, mobile: false }],
    ['desktop Firefox', FIREFOX, 'Linux x86_64', 0, { appleTouch: false, mobile: false }],
  ])('%s', (_name, userAgent, platform, maxTouchPoints, expected) => {
    expect(detectDevice({ userAgent, platform, maxTouchPoints })).toMatchObject(expected);
  });

  it.each([
    [
      'Ubuntu Firefox',
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0',
    ],
    [
      'Linux Chrome',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36',
    ],
    ['FreeBSD Firefox', 'Mozilla/5.0 (X11; FreeBSD amd64; rv:124.0) Gecko/20100101 Firefox/124.0'],
    [
      'ChromeOS',
      'Mozilla/5.0 (X11; CrOS x86_64 15662.76.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36',
    ],
    ['Android Chrome', ANDROID],
  ])('marks Alt+digit as taken on %s', (_name, userAgent) => {
    expect(detectDevice({ userAgent, platform: '', maxTouchPoints: 0 }).altDigitsTaken).toBe(true);
  });

  it.each([
    ['Windows Chrome', WINDOWS_CHROME],
    [
      'Windows Firefox',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0',
    ],
    ['Windows Edge', `${WINDOWS_CHROME} Edg/123.0`],
    ['macOS Safari', MAC],
    ['iPhone Safari', IPHONE_SAFARI],
    [
      // The match is case-sensitive, so jsdom's lower-case linux keeps plain Alt+digit free in component tests.
      'jsdom lower-case linux',
      'Mozilla/5.0 (linux) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/22.0',
    ],
  ])('leaves Alt+digit free on %s', (_name, userAgent) => {
    expect(detectDevice({ userAgent, platform: '', maxTouchPoints: 0 }).altDigitsTaken).toBe(false);
  });

  it('treats userAgentData.mobile as mobile', () => {
    const base = { userAgent: WINDOWS_CHROME, platform: 'Win32', maxTouchPoints: 0 };
    expect(detectDevice({ ...base, userAgentData: { mobile: true } }).mobile).toBe(true);
    expect(detectDevice({ ...base, userAgentData: { mobile: false } }).mobile).toBe(false);
  });

  it('follows the presence of audioSession', () => {
    const base = { userAgent: IPHONE_SAFARI, platform: 'iPhone', maxTouchPoints: 5 };
    expect(detectDevice({ ...base, audioSession: { type: 'auto' } }).audioSession).toBe(true);
    expect(detectDevice(base).audioSession).toBe(false);
  });
});
