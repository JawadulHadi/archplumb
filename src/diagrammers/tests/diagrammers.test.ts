import { describe, expect, it } from 'vitest';
import { SHOP } from '../../../test/helpers.js';
import { emptyModel, loadConfig, type Delta, type GraphPicture, type Table } from '../../core/index.js';
import { extract } from '../../extractors/index.js';
import { draw, driftDiagram, toSvg } from '../index.js';
import { layout } from '../svg/layout.js';

const model = extract(loadConfig(SHOP));

describe('golden files', () => {
  for (const backend of ['mermaid', 'd2', 'dot'] as const)
    it(`renders every diagram with ${backend}`, async () => {
      const diagrams = draw(model, { backend, cycles: [['orders', 'users']] });
      const all = diagrams.map((d) => `=== ${d.path}\n${d.content}`).join('\n');
      await expect(all).toMatchFileSnapshot(`../../../test/golden/diagrams.${backend}.txt`);
    });
});

describe('architecture view', () => {
  const content = (m = model): string =>
    draw(m, { types: ['arch'] }).find((d) => d.path === 'architecture.mmd')!.content;

  it('layers modules and shows the systems they reach', () => {
    const out = content();
    for (const text of [
      'Entry points',
      'Foundation',
      'Data stores',
      'Relational database',
      'Document database',
      'External HTTP services',
      'Queue emails',
      'API clients',
    ])
      expect(out).toContain(text);
    expect(out).not.toContain('bootstrap');
  });

  it('keeps a store that no request reaches', () => {
    const idle = structuredClone(model);
    idle.endpoints = [];
    const out = content(idle);
    expect(out).toContain('|"defines"|');
    expect(out).not.toContain('API clients');
  });

  it('shows a schema known only from SQL', () => {
    const sqlOnly = structuredClone(model);
    sqlOnly.endpoints = [];
    sqlOnly.tables = sqlOnly.tables.filter((t) => t.source === 'sql');
    expect(content(sqlOnly)).toContain('Relational database');
  });
});

describe('dependency view', () => {
  it('labels the files of a root module by name, with one source root or several', () => {
    const roots = emptyModel();
    roots.modules = [
      { id: '(root)', files: ['src/app.module.ts', 'src/main.ts'] },
      { id: 'apps/a/(root)', files: ['apps/a/server.ts', 'apps/a/worker.ts'] },
    ];
    const content = draw(roots, { types: ['deps'] })
      .map((d) => d.content)
      .join('\n');
    for (const name of ['app.module.ts', 'main.ts', 'server.ts', 'worker.ts']) expect(content).toContain(`["${name}"]`);
  });
});

describe('limits and safety', () => {
  it('escapes hostile and reserved names', () => {
    const hostile = emptyModel();
    hostile.modules = [
      { id: 'end', files: [] },
      { id: 'a"]<script>', files: [] },
    ];
    const [diagram] = draw(hostile, { types: ['arch'] });
    expect(diagram?.content).not.toMatch(/<script>|^\s*end\[/m);
  });

  const table = (name: string, to?: string): Table => ({
    id: `sql:${name}`,
    name,
    source: 'sql',
    kind: 'table',
    file: 'x.sql',
    columns: [{ name: 'id', type: 'int', pk: true, fk: false, unique: true, nullable: false }],
    indexes: [],
    relations: to ? [{ to, kind: 'many-to-one', column: 'id' }] : [],
  });

  it('draws every table, column, file and step, however many there are', () => {
    const big = structuredClone(model);
    big.tables = Array.from({ length: 300 }, (_, i) => table(`t${i}`, i ? `t${i - 1}` : undefined));
    big.modules = [{ id: 'huge', files: Array.from({ length: 200 }, (_, i) => `src/huge/f${i}.ts`) }];
    const [endpoint] = big.endpoints;
    if (endpoint)
      endpoint.steps = Array.from({ length: 90 }, (_, i) => ({
        from: 'A',
        to: 'B',
        label: `step${i}`,
        kind: 'call' as const,
      }));
    const diagrams = draw(big, { types: ['er', 'deps', 'flow'] });
    expect(diagrams.flatMap((d) => d.notes)).toEqual([]);
    const svg = (path: string | RegExp): string => {
      const d = diagrams.find((x) => (typeof path === 'string' ? x.path === path : path.test(x.path)))!;
      return toSvg(d.picture, d.title);
    };
    expect(svg('er-sql.mmd').match(/>id: int/g)).toHaveLength(300);
    expect(svg('deps/huge.mmd').match(/>f\d+\.ts</g)).toHaveLength(200);
    expect(diagrams.filter((d) => d.type === 'flow').some((d) => toSvg(d.picture, d.title).includes('>step89<'))).toBe(
      true,
    );
  });

  it('colours added and removed dependencies', () => {
    const delta = (type: Delta['type'], subject: string): Delta => ({
      id: subject,
      type,
      kind: 'dependency',
      subject,
      detail: '',
    });
    const diagram = driftDiagram(model, [
      delta('dep-added', 'orders -> billing'),
      delta('dep-removed', 'gone -> orders'),
    ]);
    expect(diagram?.content).toContain('gone (removed)');
    expect(diagram?.content).toContain('#1e8449');
    expect(driftDiagram(model, [])).toBeUndefined();
  });
});

describe('SVG renderer', () => {
  const diagrams = draw(model, { cycles: [['orders', 'users']] });

  it('matches the golden architecture, ER and sequence drawings', async () => {
    for (const path of ['architecture.mmd', 'er-typeorm.mmd', /flows\/post_api_orders/]) {
      const d = diagrams.find((x) => (typeof path === 'string' ? x.path === path : path.test(x.path)))!;
      await expect(toSvg(d.picture, d.title)).toMatchFileSnapshot(`../../../test/golden/${d.type}.svg`);
    }
  });

  it('is self-contained, inert and free of broken numbers', () => {
    for (const d of diagrams) {
      const svg = toSvg(d.picture, d.title);
      expect(svg).not.toMatch(/NaN|Infinity|undefined|<script|href=|@import|url\((?!#)/);
    }
  });

  it('escapes names, survives cycles and self references, and handles empty input', () => {
    const svg = toSvg(
      {
        kind: 'graph',
        nodes: [
          { id: 'a', label: '<script>&"\u0001' },
          { id: 'b', label: 'b' },
        ],
        edges: [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'a', label: 'back' },
          { from: 'a', to: 'a' },
          { from: 'a', to: 'gone' },
        ].slice(0, 3),
      },
      'x',
    );
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(toSvg({ kind: 'graph', nodes: [], edges: [] }, 'empty')).toContain('<svg');
    expect(toSvg({ kind: 'sequence', participants: [], messages: [], notes: ['n'] }, 'empty')).toContain('<svg');
    expect(
      toSvg(
        {
          kind: 'sequence',
          participants: ['A'],
          messages: [{ from: 'A', to: 'A', label: 'self', kind: 'async' }],
          notes: [],
        },
        's',
      ),
    ).toContain('self');
  });

  it('keeps boxes from overlapping', () => {
    const er = diagrams.find((d) => d.path === 'er-typeorm.mmd')!;
    const boxes = [...layout(er.picture as GraphPicture).boxes.values()].filter((b) => b.width);
    for (const a of boxes)
      for (const b of boxes)
        if (a !== b)
          expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(
            true,
          );
  });
});
