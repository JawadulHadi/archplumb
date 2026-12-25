import { describe, expect, it } from 'vitest';
import { repo } from '../../../test/helpers.js';
import { ConfigError, emptyModel, loadConfig } from '../../core/index.js';
import { annotations, headCommit, readBaseline, readDocumented } from '../index.js';

describe('git metadata', () => {
  const sha = 'a'.repeat(40);
  const head = 'ref: refs/heads/main\n';

  it('reads loose, packed and detached heads', () => {
    expect(headCommit(repo({ '.git/HEAD': head, '.git/refs/heads/main': `${sha}\n` }))).toBe(sha);
    expect(headCommit(repo({ '.git/HEAD': head, '.git/packed-refs': `${sha} refs/heads/main\n` }))).toBe(sha);
    expect(headCommit(repo({ '.git/HEAD': `${sha}\n` }))).toBe(sha);
  });

  it('follows a worktree pointer', () => {
    const root = repo({
      '.git': 'gitdir: meta/wt\n',
      'meta/wt/HEAD': head,
      'meta/wt/commondir': '..\n',
      'meta/refs/heads/main': `${sha}\n`,
    });
    expect(headCommit(root)).toBe(sha);
  });

  it('returns nothing outside a repository', () => {
    expect(headCommit(repo())).toBeUndefined();
  });
});

describe('documented state', () => {
  it('rejects corrupt or foreign files', () => {
    const bad = repo({ 'docs/architecture/model.json': '{"schemaVersion": 9}', 'base.json': '{}', 'broken.json': '{' });
    expect(() => readDocumented(loadConfig(bad))).toThrow(ConfigError);
    expect(() => readBaseline(`${bad}/base.json`)).toThrow(ConfigError);
    expect(() => readBaseline(`${bad}/broken.json`)).toThrow(ConfigError);
    expect(readBaseline(`${bad}/none.json`)).toEqual([]);
    expect(readDocumented(loadConfig(repo()))).toBeUndefined();
    expect(emptyModel().schemaVersion).toBe(1);
  });

  it('escapes CI annotations', () => {
    const [line] = annotations([
      { id: 'x', type: 'added', kind: 'symbol', subject: 'a\n::warning::b', detail: '', file: 'a,b.ts' },
    ]);
    expect(line).toBe('::error file=a%2Cb.ts,line=1::archplumb drift: added symbol a%0A::warning::b');
  });
});
