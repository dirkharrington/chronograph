/** Read once at startup from navigator, in memory only: never stored, logged or sent. Hints only, never claims. */
export interface DeviceTraits {
  /** iPhone, iPad or iPod: userAgent has iPhone|iPad|iPod, or platform 'MacIntel' with maxTouchPoints > 1 (iPadOS). */
  readonly appleTouch: boolean;
  /** appleTouch, or userAgentData.mobile === true, or userAgent has 'Android'. */
  readonly mobile: boolean;
  /** navigator.audioSession !== undefined (Safari 16.4+). */
  readonly audioSession: boolean;
  /** userAgent matches /\b(?:X11|Linux|CrOS)\b/ (case-sensitive): plain Alt+digit belongs to the browser or desktop. */
  readonly altDigitsTaken: boolean;
}

export function detectDevice(nav: {
  readonly userAgent: string;
  readonly platform: string;
  readonly maxTouchPoints: number;
  readonly userAgentData?: { readonly mobile: boolean };
  readonly audioSession?: unknown;
}): DeviceTraits {
  const appleTouch =
    /iPhone|iPad|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const mobile =
    appleTouch || nav.userAgentData?.mobile === true || nav.userAgent.includes('Android');
  return {
    appleTouch,
    mobile,
    audioSession: nav.audioSession !== undefined,
    altDigitsTaken: /\b(?:X11|Linux|CrOS)\b/.test(nav.userAgent),
  };
}
