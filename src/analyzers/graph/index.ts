import { compare, sortBy, unique, type ArchModel, type Endpoint, type Findings, type Table } from '../../core/index.js';

/** Strongly connected components of two or more nodes (Tarjan), deterministically ordered. */
export function findCycles(edges: readonly { from: string; to: string }[]): string[][] {
  const next = new Map<string, string[]>();
  for (const { from, to } of edges) next.set(from, [...(next.get(from) ?? []), to]);
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const out: string[][] = [];

  const visit = (node: string): void => {
    order.set(node, order.size);
    low.set(node, order.get(node) as number);
    stack.push(node);
    onStack.add(node);
    for (const to of unique(next.get(node) ?? [])) {
      if (!order.has(to)) {
        visit(to);
        low.set(node, Math.min(low.get(node) as number, low.get(to) as number));
      } else if (onStack.has(to)) low.set(node, Math.min(low.get(node) as number, order.get(to) as number));
    }
    if (low.get(node) !== order.get(node)) return;
    const component = stack.splice(stack.indexOf(node));
    for (const n of component) onStack.delete(n);
    if (component.length > 1) out.push(component.sort(compare));
  };

  for (const node of unique(next.keys())) if (!order.has(node)) visit(node);
  return sortBy(out, (c) => c.join());
}

export const nestEdges = (model: ArchModel): { from: string; to: string }[] => {
  const known = new Set(model.nestModules.map((m) => m.name));
  return model.nestModules.flatMap((m) => m.imports.filter((i) => known.has(i)).map((to) => ({ from: m.name, to })));
};

export function fanIn(edges: readonly { from: string; to: string }[]): Findings['fanIn'] {
  const count = new Map<string, number>();
  for (const { to } of edges) count.set(to, (count.get(to) ?? 0) + 1);
  return [...count]
    .map(([module, dependents]) => ({ module, dependents }))
    .sort((a, b) => b.dependents - a.dependents || compare(a.module, b.module));
}

const AUTH = /auth|guard|jwt|session|passport|permission|token|protect/i;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const unguarded = (endpoints: Endpoint[]): Endpoint[] =>
  endpoints.filter((e) => MUTATING.has(e.method) && !e.guards.length && !e.middleware.some((m) => AUTH.test(m)));

const plain = (name: string): string => name.toLowerCase().replace(/[_-]/g, '').replace(/s$/, '');

/** Where an ORM model and the SQL migrations disagree about the physical schema. */
export function schemaMismatches(tables: Table[]): string[] {
  const sql = new Map(tables.filter((t) => t.source === 'sql').map((t) => [plain(t.name), t]));
  if (!sql.size) return [];
  const out: string[] = [];
  for (const table of tables.filter((t) => t.source === 'typeorm' || t.source === 'prisma')) {
    const real = sql.get(plain(table.name));
    if (!real) {
      out.push(`${table.source} ${table.name}: no matching table in the SQL files`);
      continue;
    }
    const have = new Set(real.columns.map((c) => plain(c.name)));
    const want = new Set(table.columns.map((c) => plain(c.name)));
    for (const c of table.columns)
      if (!have.has(plain(c.name))) out.push(`${table.source} ${table.name}.${c.name}: not in SQL`);
    for (const c of real.columns)
      if (!want.has(plain(c.name))) out.push(`sql ${real.name}.${c.name}: not in ${table.source}`);
  }
  return unique(out);
}

export function analyze(model: ArchModel): Findings {
  const moduleCycles = findCycles(model.dependencies.filter((d) => d.kind === 'import'));
  return {
    cycles: sortBy([...moduleCycles, ...findCycles(nestEdges(model))], (c) => c.join()),
    fanIn: fanIn(model.dependencies),
    unguarded: unguarded(model.endpoints),
    schemaMismatches: schemaMismatches(model.tables),
  };
}
