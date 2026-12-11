/**
 * True when the app runs inside another page (design 3.12, ASVS 14.4.7). Comparing window references is allowed across
 * origins. A null top or a throwing getter counts as framed.
 */
export function isFramed(win: { readonly top: unknown; readonly self: unknown }): boolean {
  try {
    return win.top !== win.self;
  } catch {
    return true;
  }
}
