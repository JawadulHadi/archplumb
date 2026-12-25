import { createHash } from 'node:crypto';

/** Code-unit order, so output does not depend on the machine's locale. */
export const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const unique = (values: Iterable<string>): string[] => [...new Set(values)].sort(compare);

export const sortBy = <T>(values: readonly T[], key: (value: T) => string): T[] =>
  [...values].sort((a, b) => compare(key(a), key(b)));

/** JSON with sorted object keys. Array order is preserved. */
export function stableStringify(value: unknown): string {
  const sortKeys = (_: string, v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => compare(a, b)))
      : v;
  return JSON.stringify(value, sortKeys, 2) + '\n';
}

export const hash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 12);

export const toPosix = (path: string): string => path.replace(/\\/g, '/');

/** Readable, collision-free identifier safe for file names and diagram node IDs. */
export function slug(text: string): string {
  const base = text.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'root';
  return /^[A-Za-z0-9_]+$/.test(text) ? text : `${base}_${hash(text).slice(0, 6)}`;
}

/** Supports `**`, `*` and `?`. */
export function globToRegExp(glob: string): RegExp {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string;
    if (c === '*' && glob[i + 1] === '*') {
      const slash = glob[i + 2] === '/';
      out += slash ? '(?:.*/)?' : '.*';
      i += slash ? 2 : 1;
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}
