import { describe, expect, it } from 'vitest';
import { SHOP } from '../../../test/helpers.js';
import { emptyModel, loadConfig, type ArchModel } from '../../core/index.js';
import { extract } from '../../extractors/index.js';
import { detectDrift, diffModels } from '../drift/index.js';
import { analyze, findCycles } from '../graph/index.js';

const shop = extract(loadConfig(SHOP));
const changed = (mutate: (model: ArchModel) => void): string[] => {
  const after = structuredClone(shop);
  mutate(after);
  return diffModels(shop, after).map((d) => `${d.type} ${d.kind} ${d.subject}`);
};

describe('graph', () => {
  it('finds cycles and ignores self edges', () => {
    const edges = [
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'a'],
      ['c', 'd'],
      ['d', 'd'],
    ].map(([from = '', to = '']) => ({ from, to }));
    expect(findCycles(edges)).toEqual([['a', 'b', 'c']]);
  });

  it('summarises the fixture', () => {
    const findings = analyze(shop);
    expect(findings.cycles).toContainEqual(['OrdersModule', 'UsersModule']);
    expect(findings.fanIn[0]).toEqual({ module: 'shared', dependents: 3 });
    expect(findings.unguarded.map((e) => e.id)).toEqual(['DELETE /api/orders/:id']);
    expect(findings.schemaMismatches).toContain('prisma Line: no matching table in the SQL files');
  });

  it('compares ORM columns with SQL columns', () => {
    const model = structuredClone(shop);
    model.tables.find((t) => t.id === 'sql:orders')?.columns.pop();
    expect(analyze(model).schemaMismatches).toContain('typeorm orders.total: not in SQL');
  });
});

describe('drift', () => {
  it('is empty for identical models', () => {
    expect(changed(() => {})).toEqual([]);
  });

  it('classifies every kind of change', () => {
    const result = changed((model) => {
      const users = model.modules.find((m) => m.id === 'users');
      if (users) users.id = 'accounts';
      const table = model.tables.find((t) => t.id === 'sql:users');
      if (table) Object.assign(table, { id: 'sql:accounts' });
      model.tables.find((t) => t.id === 'sql:orders')?.columns.pop();
      model.tables = model.tables.filter((t) => t.id !== 'prisma:Line');
      const endpoint = model.endpoints.find((e) => e.id === 'POST /api/orders');
      if (endpoint) endpoint.id = 'PUT /api/orders';
      model.endpoints.find((e) => e.id === 'GET /api/orders/:id')?.guards.push('G');
      model.dependencies.pop();
      model.dependencies.push({ from: 'billing', to: 'users', kind: 'import' });
      const file = model.files.find((f) => f.path === 'src/shared/auth.guard.ts');
      if (file) file.path = 'src/auth/auth.guard.ts';
    });
    expect(result).toEqual(
      expect.arrayContaining([
        'renamed module accounts',
        'renamed table sql:accounts',
        'table-changed table sql:orders',
        'removed table prisma:Line',
        'renamed endpoint PUT /api/orders',
        'signature-changed endpoint GET /api/orders/:id',
        'dep-added dependency billing -> users',
        'moved symbol src/auth/auth.guard.ts#AuthGuard',
      ]),
    );
    expect(result.some((r) => r.startsWith('dep-removed'))).toBe(true);
  });

  it('applies the baseline and threshold', () => {
    const current = structuredClone(shop);
    current.tables.pop();
    const input = { documented: shop, current, threshold: 0 };
    const first = detectDrift(input);
    expect(first.passed).toBe(false);
    expect(detectDrift({ ...input, threshold: 1 }).passed).toBe(true);
    expect(detectDrift({ ...input, accepted: first.deltas.map((d) => d.id) })).toMatchObject({
      passed: true,
      deltas: [],
    });
  });

  it('does not let an old acceptance hide a new change to the same table', () => {
    const one = structuredClone(shop);
    one.tables.find((t) => t.id === 'sql:orders')?.columns.pop();
    const two = structuredClone(one);
    two.tables.find((t) => t.id === 'sql:orders')?.columns.pop();
    expect(diffModels(shop, one)[0]?.id).not.toBe(diffModels(shop, two)[0]?.id);
  });

  it('fails when nothing is documented', () => {
    expect(detectDrift({ current: emptyModel(), threshold: 5 }).passed).toBe(false);
  });
});
