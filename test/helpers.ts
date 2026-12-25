import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SHOP = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'shop');

/** A throwaway repository built from a path-to-content map. */
export function repo(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'archplumb-test-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

export function copyShop(): string {
  const root = repo();
  cpSync(SHOP, root, { recursive: true, filter: (path) => !path.endsWith('reports') });
  return root;
}
