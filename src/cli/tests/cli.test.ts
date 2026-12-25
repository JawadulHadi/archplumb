import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyShop, repo } from '../../../test/helpers.js';
import { main, VERSION } from '../main.js';

function run(args: string[], env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = main(args, { out: (l) => out.push(l), err: (l) => err.push(l), env: { ...env } });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8');

describe('end to end', () => {
  it('documents a repository, catches drift and accepts it', () => {
    const root = copyShop();
    const at = ['--root', root];
    expect(run(['all', ...at])).toMatchObject({ code: 1, err: expect.stringContaining('Nothing is documented') });

    expect(run(['draw', ...at]).code).toBe(0);
    expect(run(['drift', ...at]).code).toBe(0);
    expect(run(['all', ...at]).code).toBe(0);

    const sql = join(root, 'migrations/002_total.sql');
    writeFileSync(sql, `${readFileSync(sql, 'utf8')}\nALTER TABLE users ADD COLUMN nickname text;\n`);
    const drifted = run(['drift', ...at], { GITHUB_ACTIONS: 'true' });
    expect(drifted.code).toBe(1);
    expect(drifted.out).toMatch(/table-changed\s+table\s+sql:users/);
    expect(drifted.out).toContain('::error file=migrations/001_init.sql');
    expect(run(['drift', ...at, '--threshold', '5']).code).toBe(0);

    expect(run(['drift', ...at, '--accept']).code).toBe(0);
    expect(run(['drift', ...at]).code).toBe(0);
  });

  it('flags and removes diagrams for deleted code', () => {
    const root = copyShop();
    const at = ['--root', root];
    run(['all', '--update', ...at]);
    const flow = run(['draw', ...at])
      .out.split('\n')
      .find((l) => l.includes('flows/post_billing'))!;
    rmSync(join(root, 'src/billing/routes.ts'));
    expect(run(['drift', ...at]).out).toMatch(/stale\s+diagram\s+.*post_billing/);
    run(['draw', ...at]);
    expect(existsSync(join(root, flow))).toBe(false);
    expect(run(['drift', ...at]).code).toBe(0);
  });

  it('writes single files, selected types and reports', () => {
    const root = copyShop();
    const at = ['--root', root];
    expect(run(['extract', ...at]).out).toBe('reports/model.json');
    expect(run(['map', ...at, '--out', 'map.mmd']).out).toBe('map.mmd');
    expect(read(root, 'map.mmd')).toContain('flowchart LR');
    expect(run(['draw', ...at, '--type', 'er', '--backend', 'd2', '--out', 'd']).out).toContain('d/er-sql.d2');
    expect(run(['draw', ...at, '--format', 'dot', '--type', 'arch', '--out', 'g']).out).toContain('g/architecture.dot');
    expect(run(['report', ...at, '--format', 'md,sarif', '--out', 'r']).out).toContain('r/report.sarif');
    expect(JSON.parse(read(root, 'r/drift-report.json'))).toMatchObject({ documented: false });
  });

  it('draws SVG without any external tool', () => {
    const root = copyShop();
    expect(run(['draw', '--root', root, '--format', 'svg', '--out', 's']).out).toContain('s/architecture.svg');
    expect(run(['map', '--root', root, '--out', 'a.svg']).out).toBe('a.svg');
    expect(read(root, 'a.svg')).toContain('<svg');
  });

  it('compares two checkouts', () => {
    const [before, after] = [copyShop(), copyShop()];
    writeFileSync(
      join(after, 'src/billing/extra.ts'),
      "import { AuthGuard } from '../shared/auth.guard'; export const a = AuthGuard;",
    );
    const result = run(['compare', '--root', after, '--base', before]);
    expect(result.out).toMatch(/dep-added\s+dependency billing -> shared/);
    expect(result.out).toContain('reports/changes.svg');
    expect(run(['compare', '--root', after, '--base', after]).out).toBe('0 change(s).');
    expect(run(['compare', '--root', after]).code).toBe(2);
  });

  it('says when there is nothing to draw', () => {
    expect(run(['draw', '--root', repo(), '--type', 'er', '--out', 'x.mmd']).err).toContain('Nothing to draw');
  });
});

describe('arguments and exit codes', () => {
  it('shows help and version', () => {
    expect(run(['--help']).out).toContain('Exit codes');
    expect(run([]).code).toBe(2);
    expect(run(['-v']).out).toBe(VERSION);
  });

  it.each([
    [['bogus'], 2],
    [['drift', 'extra'], 2],
    [['drift', '--nope'], 2],
    [['draw', '--type', 'pie'], 2],
    [['drift', '--threshold', '-1'], 2],
    [['extract', '--out', '../escape.json'], 3],
    [['extract', '--root', 'no-such-dir'], 3],
  ])('%j exits %i', (args, code) => {
    expect(run(args as string[]).code).toBe(code);
  });

  it('keeps the version in step with the manifests', () => {
    for (const path of ['package.json', 'plugin/.claude-plugin/plugin.json'])
      expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ version: VERSION });
  });
});
