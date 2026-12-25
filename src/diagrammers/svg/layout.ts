/**
 * Layered layout with no size limit. Nodes go into columns (their group, or the
 * longest path to them), edges that skip columns get waypoints so they pass
 * between boxes, and columns are ordered to reduce crossings.
 */
import { compare } from '../../core/index.js';
import type { Graph } from '../graph.js';

export const CHAR = 7.3;
export const ROW = 18;
export const HEADER = 34;
const COLUMN_GAP = 90;
const NODE_GAP = 26;
const MIN_WRAP_HEIGHT = 900;

export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layout {
  width: number;
  height: number;
  boxes: Map<string, Box>;
  regions: { label: string; x: number; y: number; width: number; height: number }[];
  /** For each edge, the waypoints between its two ends. */
  waypoints: { x: number; y: number }[][];
}

interface Item {
  id: string;
  width: number;
  height: number;
  column: number;
  group?: string;
  links: Item[];
  y: number;
}

/** Longest-path columns, ignoring the edges that close a cycle. */
function depths(graph: Graph): Map<string, number> {
  const next = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const e of graph.edges) if (e.from !== e.to) next.get(e.from)?.push(e.to);
  const state = new Map<string, 'open' | 'done'>();
  const order: string[] = [];
  const back = new Set<string>();
  // Iterative, so very long dependency chains cannot overflow the stack.
  for (const root of next.keys()) {
    const stack: [string, number][] = [[root, 0]];
    if (state.has(root)) continue;
    state.set(root, 'open');
    while (stack.length) {
      const frame = stack[stack.length - 1] as [string, number];
      const [node, index] = frame;
      const to = next.get(node)?.[index];
      if (to === undefined) {
        state.set(node, 'done');
        order.push(node);
        stack.pop();
        continue;
      }
      frame[1]++;
      if (state.get(to) === 'open') back.add(`${node}\0${to}`);
      else if (!state.has(to)) {
        state.set(to, 'open');
        stack.push([to, 0]);
      }
    }
  }
  const depth = new Map<string, number>(order.map((id) => [id, 0]));
  for (const node of order.reverse())
    for (const to of next.get(node) ?? [])
      if (!back.has(`${node}\0${to}`)) depth.set(to, Math.max(depth.get(to) ?? 0, (depth.get(node) ?? 0) + 1));
  return depth;
}

function columnsOf(graph: Graph): Map<string, number> {
  if (!graph.groups?.length) return depths(graph);
  const index = new Map(graph.groups.map((g, i) => [g.id, i + 1]));
  // Ungrouped nodes (the client) come first.
  return new Map(graph.nodes.map((n) => [n.id, (n.group && index.get(n.group)) || 0]));
}

const size = (node: Graph['nodes'][number]): { width: number; height: number } => {
  const longest = Math.max(node.label.length, ...(node.rows ?? []).map((r) => r.length));
  return {
    width: Math.max(150, Math.round(longest * CHAR) + 32),
    height: node.rows?.length ? HEADER + node.rows.length * ROW + 8 : 48,
  };
};

/** Split tall columns so large schemas stay roughly screen shaped. */
function wrap(columns: Item[][]): Item[][] {
  const area = columns.flat().reduce((sum, i) => sum + (i.width + COLUMN_GAP) * (i.height + NODE_GAP), 0);
  const limit = Math.max(MIN_WRAP_HEIGHT, Math.sqrt(area / 1.6));
  return columns.flatMap((column) => {
    const parts: Item[][] = [[]];
    let height = 0;
    for (const item of column) {
      if (height + item.height > limit && parts[parts.length - 1]?.length) {
        parts.push([]);
        height = 0;
      }
      parts[parts.length - 1]?.push(item);
      height += item.height + NODE_GAP;
    }
    return parts;
  });
}

function reduceCrossings(columns: Item[][]): void {
  const position = new Map<Item, number>();
  const index = (column: Item[]): void => column.forEach((item, i) => position.set(item, (i + 0.5) / column.length));
  columns.forEach(index);
  for (let sweep = 0; sweep < 6; sweep++)
    for (const column of sweep % 2 ? [...columns].reverse() : columns) {
      const score = (item: Item): number =>
        item.links.length
          ? item.links.reduce((sum, l) => sum + (position.get(l) ?? 0), 0) / item.links.length
          : (position.get(item) ?? 0);
      const scored = new Map(column.map((item) => [item, score(item)]));
      column.sort((a, b) => (scored.get(a) as number) - (scored.get(b) as number) || compare(a.id, b.id));
      index(column);
    }
}

export function layout(graph: Graph): Layout {
  const column = columnsOf(graph);
  const items = new Map<string, Item>(
    graph.nodes.map((n) => [
      n.id,
      { id: n.id, ...size(n), column: column.get(n.id) ?? 0, group: n.group, links: [], y: 0 },
    ]),
  );
  const columns: Item[][] = [];
  const place = (item: Item): void => {
    (columns[item.column] ??= []).push(item);
  };
  [...items.values()].sort((a, b) => compare(a.id, b.id)).forEach(place);

  const chains = graph.edges.map((edge, n) => {
    const from = items.get(edge.from);
    const to = items.get(edge.to);
    if (!from || !to) return [];
    const step = Math.sign(to.column - from.column);
    const chain: Item[] = [];
    for (let c = from.column + step; step && c !== to.column; c += step) {
      const waypoint: Item = { id: `~${n}:${c}`, width: 0, height: 4, column: c, links: [], y: 0 };
      place(waypoint);
      chain.push(waypoint);
    }
    const all = [from, ...chain, to];
    for (let i = 1; i < all.length; i++) {
      (all[i - 1] as Item).links.push(all[i] as Item);
      (all[i] as Item).links.push(all[i - 1] as Item);
    }
    return chain;
  });

  const filled = columns.filter(Boolean);
  reduceCrossings(filled);
  const wrapped = wrap(filled);

  const top = graph.groups?.length ? 56 : 24;
  const heights = wrapped.map((c) => c.reduce((sum, i) => sum + i.height + NODE_GAP, -NODE_GAP));
  const tallest = heights.reduce((a, b) => Math.max(a, b), 0);
  const boxes = new Map<string, Box>();
  const spans = new Map<string, { left: number; right: number }>();
  let x = 24;
  wrapped.forEach((list, c) => {
    const width = list.reduce((a, i) => Math.max(a, i.width), 0) || 40;
    let y = top + (tallest - (heights[c] as number)) / 2;
    for (const item of list) {
      item.y = y;
      boxes.set(item.id, { id: item.id, x: x + (width - item.width) / 2, y, width: item.width, height: item.height });
      if (item.group) {
        const span = spans.get(item.group);
        spans.set(item.group, { left: Math.min(span?.left ?? x, x), right: Math.max(span?.right ?? 0, x + width) });
      }
      y += item.height + NODE_GAP;
    }
    x += width + COLUMN_GAP;
  });

  const regions = (graph.groups ?? []).flatMap((g) => {
    const span = spans.get(g.id);
    if (!span) return [];
    const need = Math.max(0, g.label.length * CHAR + 24 - (span.right - span.left + 32));
    return [
      {
        label: g.label,
        x: span.left - 16 - need / 2,
        y: 16,
        width: span.right - span.left + 32 + need,
        height: tallest + top,
      },
    ];
  });
  return {
    width: Math.round(x - COLUMN_GAP + 48),
    height: Math.round(tallest + top + 32),
    boxes,
    regions,
    waypoints: chains.map((chain) => chain.map((w) => ({ x: (boxes.get(w.id) as Box).x + 20, y: w.y + 2 }))),
  };
}
