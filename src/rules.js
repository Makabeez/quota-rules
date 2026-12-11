import data from '../rules/fr-ch-geneva.json' with { type: 'json' };

/**
 * Load the bundled FR-resident / Geneva-employer rule set.
 * Uses a JSON import so the same code runs in Node and in browser bundlers (Vite, esbuild).
 * Returns a deep copy, so callers can't mutate the shared rules.
 */
export function loadRules() {
  return structuredClone(data);
}
