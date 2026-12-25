/** One node-and-edge description rendered to Mermaid, D2 or DOT. */
import {
  compare,
  slug,
  sortBy,
  type Backend,
  type Diagram,
  type DiagramType,
  type GraphPicture,
} from '../core/index.js';
import { label, nodeId } from './text.js';

export type Graph = Omit<GraphPicture, 'kind'>;
export type Shape = NonNullable<Graph['nodes'][number]['shape']>;

export const EXTENSION: Record<Backend, string> = { mermaid: 'mmd', d2: 'd2', dot: 'dot' };

type Node = Graph['nodes'][number];

/** Ink on paper, with one accent for anything that holds state. */
const CLASSES: Record<Shape, string> = {
  box: 'fill:#ffffff,stroke:#1c2b33,color:#1c2b33',
  actor: 'fill:#1c2b33,stroke:#1c2b33,color:#ffffff',
  store: 'fill:#eef4f2,stroke:#0f766e,color:#1c2b33',
  queue: 'fill:#ffffff,stroke:#0f766e,color:#1c2b33',
  external: 'fill:#f8faf9,stroke:#1c2b33,color:#1c2b33,stroke-dasharray:4 3',
};

const BRACKETS: Record<Shape, [string, string]> = {
  box: ['["', '"]'],
  actor: ['(["', '"])'],
  store: ['[("', '")]'],
  queue: ['[["', '"]]'],
  external: ['["', '"]'],
};

function mermaid({ groups = [], nodes, edges }: Graph): string {
  const lines = ['flowchart LR'];
  const declare = (n: Node, indent: string): void => {
    const [open, close] = BRACKETS[n.shape ?? 'box'];
    lines.push(`${indent}${nodeId(n.id)}${open}${label(n.label)}${close}`);
  };
  for (const n of nodes.filter((x) => !x.group)) declare(n, '  ');
  for (const g of groups) {
    lines.push(`  subgraph ${nodeId(g.id)}["${label(g.label)}"]`);
    for (const n of nodes.filter((x) => x.group === g.id)) declare(n, '    ');
    lines.push('  end');
  }
  for (const e of edges) {
    const text = e.label ? `|"${label(e.label)}"|` : '';
    lines.push(`  ${nodeId(e.from)} ${e.dashed ? '-.->' : '-->'}${text} ${nodeId(e.to)}`);
  }
  edges.forEach((e, i) => {
    if (e.highlight) lines.push(`  linkStyle ${i} stroke:#b42318,stroke-width:2px`);
  });
  for (const [shape, style] of Object.entries(CLASSES)) {
    const members = nodes.filter((n) => n.shape === shape).map((n) => nodeId(n.id));
    if (members.length) lines.push(`  classDef ${shape}Node ${style}`, `  class ${members.join(',')} ${shape}Node`);
  }
  return lines.join('\n');
}

const D2_SHAPE: Partial<Record<Shape, string>> = { actor: 'person', store: 'cylinder', queue: 'queue' };

function d2({ groups = [], nodes, edges }: Graph): string {
  const lines = ['direction: right'];
  const path = new Map(nodes.map((n) => [n.id, n.group ? `${slug(n.group)}.${slug(n.id)}` : slug(n.id)]));
  for (const g of groups) lines.push(`${slug(g.id)}: "${label(g.label)}"`);
  for (const n of nodes) {
    const shape = n.shape && D2_SHAPE[n.shape];
    lines.push(`${path.get(n.id)}: "${label(n.label)}"${shape ? ` { shape: ${shape} }` : ''}`);
  }
  for (const e of edges) {
    const style = [e.dashed && 'stroke-dash: 4', e.highlight && 'stroke: "#b42318"'].filter(Boolean);
    const text = e.label ? `: "${label(e.label)}"` : e.label === undefined && style.length ? ':' : '';
    lines.push(
      `${path.get(e.from)} -> ${path.get(e.to)}${text}${style.length ? ` { style: { ${style.join('; ')} } }` : ''}`,
    );
  }
  return lines.join('\n');
}

const DOT_SHAPE: Record<Shape, string> = {
  box: 'box',
  actor: 'oval',
  store: 'cylinder',
  queue: 'box3d',
  external: 'box',
};

function dot({ groups = [], nodes, edges }: Graph): string {
  const lines = ['digraph archplumb {', '  rankdir=LR;', '  node [shape=box];'];
  const declare = (n: Node, indent: string): void => {
    const shape = n.shape && n.shape !== 'box' ? `, shape=${DOT_SHAPE[n.shape]}` : '';
    lines.push(`${indent}"${slug(n.id)}" [label="${label(n.label)}"${shape}];`);
  };
  for (const n of nodes.filter((x) => !x.group)) declare(n, '  ');
  for (const g of groups) {
    lines.push(`  subgraph "cluster_${slug(g.id)}" {`, `    label="${label(g.label)}";`);
    for (const n of nodes.filter((x) => x.group === g.id)) declare(n, '    ');
    lines.push('  }');
  }
  for (const e of edges) {
    const attrs = [
      e.label && `label="${label(e.label)}"`,
      e.dashed && 'style=dashed',
      e.highlight && 'color="#b42318"',
    ].filter(Boolean);
    lines.push(`  "${slug(e.from)}" -> "${slug(e.to)}"${attrs.length ? ` [${attrs.join(', ')}]` : ''};`);
  }
  return [...lines, '}'].join('\n');
}

const RENDERERS: Record<Backend, (g: Graph) => string> = { mermaid, d2, dot };

export function graph(type: DiagramType, title: string, path: string, spec: Graph, backend: Backend): Diagram {
  const ordered: Graph = {
    groups: spec.groups,
    nodes: sortBy(spec.nodes, (n) => n.id),
    edges: [...spec.edges].sort((a, b) => compare(a.from, b.from) || compare(a.to, b.to)),
  };
  return {
    type,
    title,
    path: `${path}.${EXTENSION[backend]}`,
    content: RENDERERS[backend](ordered),
    notes: [],
    picture: { kind: 'graph', ...ordered },
  };
}
