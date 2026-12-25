import { describe, expect, it } from 'vitest';
import { repo } from '../../../test/helpers.js';
import { loadTypeScript } from '../typescript-loader.js';
import {
  ConfigError,
  DependencyError,
  globToRegExp,
  loadConfig,
  resolveInside,
  slug,
  stableStringify,
} from '../index.js';

describe('utilities', () => {
  it('sorts object keys but keeps array order', () => {
    expect(stableStringify({ b: [2, 1], a: 1 })).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    1\n  ]\n}\n');
  });

  it('matches globs', () => {
    expect(globToRegExp('**/*.sql').test('a/b/c.sql')).toBe(true);
    expect(globToRegExp('**/*.sql').test('c.sql')).toBe(true);
    expect(globToRegExp('*.config.?s').test('x.config.ts')).toBe(true);
    expect(globToRegExp('*.ts').test('a/b.ts')).toBe(false);
  });

  it('keeps slugs collision free', () => {
    expect(slug('users')).toBe('users');
    expect(slug('a-b')).not.toBe(slug('a_b'));
  });
});

describe('config', () => {
  it('applies defaults', () => {
    const config = loadConfig(repo({ 'src/a.ts': '' }));
    expect(config.sourceRoots).toEqual(['src']);
    expect(config.drift).toEqual({ threshold: 0, baseline: 'archplumb.baseline.json' });
  });

  it('reads overrides', () => {
    const root = repo({ 'archplumb.config.json': '{"moduleDepth": 2, "drift": {"threshold": 3}}' });
    expect(loadConfig(root)).toMatchObject({ moduleDepth: 2, drift: { threshold: 3 } });
  });

  it.each([
    ['unknown key', '{"nope": 1}'],
    ['wrong type', '{"moduleDepth": "2"}'],
    ['unknown drift key', '{"drift": {"limit": 1}}'],
    ['not an object', '[1]'],
    ['inherited key', '{"constructor": 1}'],
    ['output outside the repository', '{"outDir": "../elsewhere"}'],
    ['unparseable file', '{"a": ['],
  ])('rejects %s', (_, content) => {
    expect(() => loadConfig(repo({ 'archplumb.config.json': content }))).toThrow(ConfigError);
  });

  it('rejects missing paths', () => {
    expect(() => loadConfig('does-not-exist')).toThrow(ConfigError);
    expect(() => loadConfig(repo(), 'missing.json')).toThrow(ConfigError);
    expect(() => resolveInside(repo(), '..')).toThrow(ConfigError);
  });
});

describe('parser dependency', () => {
  it('loads TypeScript 5 and explains how to install it when absent', () => {
    expect(loadTypeScript([import.meta.url]).version).toMatch(/^5\./);
    const nowhere = [
      `${repo()}/package.json`,
      `${repo({ 'node_modules/typescript/index.js': "exports.version = '7.0.0';" })}/package.json`,
    ];
    expect(() => loadTypeScript(nowhere)).toThrow(DependencyError);
    expect(() => loadTypeScript(nowhere)).toThrow(/npm install --prefix .*typescript@5/);
  });
});
