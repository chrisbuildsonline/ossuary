import { vi } from 'vitest';

/** Test helper: makes `matchMedia('(prefers-reduced-motion: reduce)')` answer `reduced`. */
export function stubReducedMotion(reduced: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
