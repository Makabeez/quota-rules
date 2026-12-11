import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

/** Load the bundled FR-resident / Geneva-employer rule set. */
export function loadRules() {
  const path = join(here, '..', 'rules', 'fr-ch-geneva.json');
  return JSON.parse(readFileSync(path, 'utf8'));
}
