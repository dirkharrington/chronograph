/** Test-only stand-in for the vite-plugin-pwa virtual module; tests replace it with vi.mock. */
export function useRegisterSW(): never {
  throw new Error(
    'virtual:pwa-register/react is only available in the PWA build; mock it in tests',
  );
}
