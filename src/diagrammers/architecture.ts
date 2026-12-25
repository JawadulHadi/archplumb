/**
 * The system view: who calls in, the code arranged in layers by what depends on
 * what, and the data stores and external systems it reaches.
 */
import { slug, unique, type ArchModel, type Backend, type Diagram, type FlowStep } from '../core/index.js';
import { graph, type Graph, type Shape } from './graph.js';

const ROOT = '(root)';

const TIERS = [
  { id: 'tier_entry', label: 'Entry points' },
  { id: 'tier_application', label: 'Application' },
  { id: 'tier_foundation', label: 'Foundation' },
  { id: 'tier_data', label: 'Data stores' },
  { id: 'tier_external', label: 'External and async' },
];

interface Target {
  id: string;
  label: string;
  tier: string;
  shape: Shape;
}

const RELATIONAL: Target = { id: 'store_relational', label: 'Relational database', tier: 'tier_data', shape: 'store' };
const DOCUMENT: Target = { id: 'store_document', label: 'Document database', tier: 'tier_data', shape: 'store' };

/** The system a flow step reaches, if it leaves the application code. */
function target(step: FlowStep, collections: Set<string>): Target | undefined {
  if (step.kind === 'db') return collections.has(step.to.replace(/^DB /, '')) ? DOCUMENT : RELATIONAL;
  if (step.kind === 'external')
    return { id: 'ext_http', label: 'External HTTP services', tier: 'tier_external', shape: 'external' };
  if (step.kind === 'async')
    return { id: `async_${slug(step.to)}`, label: step.to, tier: 'tier_external', shape: 'queue' };
  return undefined;
}

export function architectureMap(model: ArchModel, cycles: string[][], backend: Backend): Diagram[] {
  if (!model.modules.length) return [];
  // The composition root imports everything, which hides the shape of the system.
  const dropRoot =
    model.modules.length > 1 && !model.files.some((f) => f.module === ROOT && hasEndpoint(model, f.path));
  const modules = model.modules.filter((m) => !(dropRoot && m.id === ROOT));
  const shown = new Set(modules.map((m) => m.id));
  const dependencies = model.dependencies.filter((d) => shown.has(d.from) && shown.has(d.to));
  const moduleOfFile = new Map(model.files.map((f) => [f.path, f.module]));
  const moduleOfClass = new Map(
    model.files.flatMap((f) => f.symbols.filter((s) => s.kind === 'class').map((s) => [s.name, f.module] as const)),
  );
  const endpoints = new Map<string, number>();
  for (const e of model.endpoints) {
    const id = moduleOfFile.get(e.file);
    if (id) endpoints.set(id, (endpoints.get(id) ?? 0) + 1);
  }

  const tier = (id: string): string => {
    const used = dependencies.some((d) => d.to === id);
    const uses = dependencies.some((d) => d.from === id);
    if (endpoints.has(id) || (uses && !used)) return 'tier_entry';
    return used && !uses ? 'tier_foundation' : 'tier_application';
  };

  const nodes: Graph['nodes'] = modules.map((m) => ({
    id: `mod_${slug(m.id)}`,
    label: m.id === ROOT ? 'bootstrap' : m.id,
    group: tier(m.id),
    shape: 'box',
  }));
  const inCycle = (a: string, b: string): boolean => cycles.some((c) => c.includes(a) && c.includes(b));
  const edges: Graph['edges'] = dependencies.map((d) => ({
    from: `mod_${slug(d.from)}`,
    to: `mod_${slug(d.to)}`,
    dashed: d.kind === 'type-import',
    highlight: inCycle(d.from, d.to),
  }));

  if (endpoints.size) {
    nodes.push({ id: 'client', label: 'API clients', shape: 'actor' });
    for (const [id, count] of endpoints)
      edges.push({ from: 'client', to: `mod_${slug(id)}`, label: `${count} endpoint${count > 1 ? 's' : ''}` });
  }

  const collections = new Set(model.tables.filter((t) => t.source === 'mongoose').map((t) => t.name));
  const reached = new Map<string, Target>();
  const links = new Map<string, { from: string; to: string; dashed?: boolean; label?: string }>();
  const link = (module: string, to: Target, dashed?: boolean): void => {
    reached.set(to.id, to);
    const from = `mod_${slug(module)}`;
    links.set(`${from}>${to.id}`, { from, to: to.id, dashed, label: dashed ? 'defines' : undefined });
  };
  for (const e of model.endpoints) {
    for (const step of e.steps) {
      const to = target(step, collections);
      const module = moduleOfClass.get(step.from) ?? moduleOfFile.get(e.file);
      if (to && module && shown.has(module)) link(module, to, to.shape === 'queue' && step.kind !== 'async');
    }
  }
  // A store no request path reaches still exists: attribute it to the modules that define it.
  for (const store of [RELATIONAL, DOCUMENT]) {
    if (reached.has(store.id)) continue;
    const defining = model.tables.filter(
      (t) => (t.source === 'mongoose') === (store === DOCUMENT) && t.source !== 'sql',
    );
    for (const id of unique(defining.map((t) => moduleOfFile.get(t.file) ?? '')))
      if (shown.has(id)) link(id, store, true);
    // Schema files alone have no owning module.
    if (store === RELATIONAL && model.tables.some((t) => t.source === 'sql')) reached.set(store.id, store);
  }
  for (const t of reached.values()) nodes.push({ id: t.id, label: t.label, group: t.tier, shape: t.shape });

  const spec: Graph = {
    groups: TIERS.filter((t) => nodes.some((n) => n.group === t.id)),
    nodes,
    edges: [...edges, ...links.values()],
  };
  const diagram = graph('arch', 'Architecture', 'architecture', spec, backend);
  if (dropRoot && model.modules.some((m) => m.id === ROOT))
    diagram.notes.push('The composition root (files directly in the source root) is left out of the architecture view');
  return [diagram];
}

const hasEndpoint = (model: ArchModel, file: string): boolean => model.endpoints.some((e) => e.file === file);
