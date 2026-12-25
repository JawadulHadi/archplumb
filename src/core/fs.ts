import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ConfigError } from './errors.js';
import { compare, toPosix } from './util.js';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', 'vendor']);

/** Every file under `root` as a sorted relative POSIX path. Symlinks are not followed. */
export function listFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) walk(path);
      else if (entry.isFile()) out.push(toPosix(relative(root, path)));
    }
  };
  walk(root);
  return out.sort(compare);
}

const escapes = (from: string, to: string): boolean => {
  const rel = relative(from, to);
  return rel === '..' || rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(rel);
};

/**
 * Resolve a configured path and refuse anything outside the repository, including
 * through a symlink. Config comes from the analysed repository, so it is untrusted.
 */
export function resolveInside(root: string, path: string): string {
  const target = resolve(root, path);
  // lstat, so a dangling symlink counts as present and is not written through.
  let existing = target;
  while (!lstatSync(existing, { throwIfNoEntry: false })) existing = dirname(existing);
  let real: string | undefined;
  try {
    real = realpathSync(existing);
  } catch {
    real = undefined;
  }
  if (!real || escapes(resolve(root), target) || escapes(realpathSync(root), real))
    throw new ConfigError(`Path "${path}" is outside the repository`);
  return target;
}

export const readText = (path: string): string =>
  readFileSync(path, 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n');

export function writeText(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}
