/** Self-contained SVG: system fonts, no scripts, no external references. */
import type { Picture, SequencePicture } from '../../core/index.js';
import type { Graph } from '../graph.js';
import { CHAR, HEADER, layout, ROW, type Box, type Layout } from './layout.js';

const INK = '#1c2b33';
const MUTED = '#64767f';
const PAPER = '#f8faf9';
const ACCENT = '#0f766e';
const ALERT = '#b42318';

const esc = (text: string): string =>
  text
    // XML 1.0 forbids most control characters.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] as string,
    );

const text = (x: number, y: number, value: string, extra = ''): string =>
  `<text x="${Math.round(x)}" y="${Math.round(y)}" ${extra}>${esc(value)}</text>`;

const document = (width: number, height: number, title: string, body: string[]): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" font-family="ui-monospace, Consolas, Menlo, monospace" font-size="12" fill="${INK}">
<title>${esc(title)}</title>
<defs>${[
    ['arrow', INK],
    ['alert', ALERT],
  ]
    .map(
      ([id, colour]) =>
        `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${colour}"/></marker>`,
    )
    .join('')}</defs>
<rect width="100%" height="100%" fill="${PAPER}"/>
${body.join('\n')}
</svg>
`;

function shape(node: Graph['nodes'][number], box: Box): string {
  const { x, y, width, height } = box;
  const kind = node.shape ?? 'box';
  const accent = kind === 'store' || kind === 'queue';
  const fill = kind === 'actor' ? INK : '#ffffff';
  const stroke = accent ? ACCENT : INK;
  const out = [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${kind === 'actor' ? height / 2 : 8}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"${kind === 'external' ? ' stroke-dasharray="6 4"' : ''}/>`,
  ];
  if (accent) out.push(`<rect x="${x}" y="${y + 4}" width="5" height="${height - 8}" fill="${ACCENT}"/>`);
  if (!node.rows?.length) {
    const colour = kind === 'actor' ? ' fill="#ffffff"' : '';
    out.push(text(x + width / 2, y + height / 2 + 4, node.label, `text-anchor="middle" font-weight="600"${colour}`));
    return out.join('');
  }
  out.push(
    text(x + width / 2, y + 22, node.label, 'text-anchor="middle" font-weight="700"'),
    `<path d="M${x} ${y + HEADER}h${width}" stroke="${INK}" stroke-width="1"/>`,
    ...node.rows.map((row, i) => text(x + 12, y + HEADER + 16 + i * ROW, row)),
  );
  return out.join('');
}

interface Point {
  x: number;
  y: number;
}

/** Horizontal-tangent curves through the given points. */
const curve = (points: Point[]): string =>
  points
    .map((p, i) => {
      if (!i) return `M${Math.round(p.x)} ${Math.round(p.y)}`;
      const previous = points[i - 1] as Point;
      const middle = Math.round((previous.x + p.x) / 2);
      return `C${middle} ${Math.round(previous.y)} ${middle} ${Math.round(p.y)} ${Math.round(p.x)} ${Math.round(p.y)}`;
    })
    .join('');

function edges(graph: Graph, plan: Layout): string[] {
  // Spread the connection points along each node's sides so arrows stay distinct.
  const ports = new Map<string, { edge: number; end: 0 | 1; other: number }[]>();
  const sides = graph.edges.map((e, i) => {
    const a = plan.boxes.get(e.from) as Box;
    const b = plan.boxes.get(e.to) as Box;
    const sameColumn = Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)) < 1;
    const forward = b.x > a.x;
    const side: [number, number] = sameColumn ? [1, 1] : forward ? [1, 0] : [0, 1];
    for (const end of [0, 1] as const) {
      const key = `${end ? e.to : e.from}\0${side[end]}`;
      ports.set(key, [...(ports.get(key) ?? []), { edge: i, end, other: (end ? a : b).y }]);
    }
    return { side, sameColumn };
  });
  const offsets = graph.edges.map((): [number, number] => [0.5, 0.5]);
  for (const list of ports.values())
    list
      .sort((a, b) => a.other - b.other || a.edge - b.edge)
      .forEach((port, i) => {
        (offsets[port.edge] as [number, number])[port.end] = (i + 1) / (list.length + 1);
      });

  return graph.edges.map((edge, i) => {
    const boxes = [plan.boxes.get(edge.from) as Box, plan.boxes.get(edge.to) as Box];
    const { side, sameColumn } = sides[i] as { side: [number, number]; sameColumn: boolean };
    const [start, end] = boxes.map((box, n) => ({
      x: box.x + (side[n] ? box.width : 0),
      y:
        n === 0 && edge.row !== undefined
          ? box.y + HEADER + 12 + edge.row * ROW
          : box.y + box.height * (offsets[i] as [number, number])[n as 0 | 1],
    })) as [Point, Point];
    const waypoints = plan.waypoints[i] ?? [];
    const loop = Math.round(Math.max(start.x, end.x) + 30 + Math.min(40, Math.abs(end.y - start.y) / 8));
    const path = sameColumn
      ? `M${Math.round(start.x)} ${Math.round(start.y)}C${loop} ${Math.round(start.y)} ${loop} ${Math.round(end.y)} ${Math.round(end.x)} ${Math.round(end.y)}`
      : curve([start, ...waypoints, end]);
    const marker = edge.highlight ? 'alert' : 'arrow';
    const dash = edge.dashed ? ' stroke-dasharray="6 4"' : '';
    const line = `<path d="${path}" fill="none" stroke="${edge.highlight ? ALERT : INK}" stroke-width="${edge.highlight ? 2 : 1.2}" opacity="0.85" marker-end="url(#${marker})"${dash}/>`;
    if (!edge.label) return line;
    const at = { x: end.x + (side[1] ? 1 : -1) * ((edge.label.length * CHAR) / 2 + 14), y: end.y - 6 };
    return (
      line +
      text(
        at.x,
        at.y,
        edge.label,
        `text-anchor="middle" font-size="11" fill="${MUTED}" stroke="${PAPER}" stroke-width="3" paint-order="stroke"`,
      )
    );
  });
}

function graphSvg(graph: Graph, title: string): string {
  const plan = layout(graph);
  return document(plan.width, plan.height, title, [
    ...plan.regions.flatMap((r) => [
      `<rect x="${Math.round(r.x)}" y="${r.y}" width="${Math.round(r.width)}" height="${Math.round(r.height)}" rx="12" fill="#eef4f2" stroke="#cfdcd8"/>`,
      text(r.x + r.width / 2, r.y + 24, r.label, `text-anchor="middle" font-weight="700" fill="${ACCENT}"`),
    ]),
    ...edges(graph, plan),
    ...graph.nodes.map((n) => shape(n, plan.boxes.get(n.id) as Box)),
  ]);
}

function sequenceSvg({ participants, messages, notes }: SequencePicture, title: string): string {
  const index = new Map(participants.map((p, i) => [p, i]));
  const longest = [...participants, ...messages.map((m) => m.label)].reduce((a, s) => Math.max(a, s.length), 0);
  const gap = Math.max(170, Math.round(longest * CHAR) + 40);
  const at = (name: string): number => 24 + gap / 2 + (index.get(name) ?? 0) * gap;
  const notesTop = 80;
  const top = notesTop + notes.length * 24 + 24;
  const rows: string[] = [];
  let y = top;
  for (const m of messages) {
    const from = at(m.from);
    const to = at(m.to);
    const dash = m.kind === 'return' ? ' stroke-dasharray="6 4"' : '';
    const path = from === to ? `M${from} ${y}h36v14h-34` : `M${from} ${y}H${to}`;
    rows.push(
      `<path d="${path}" fill="none" stroke="${m.kind === 'async' ? ACCENT : INK}" stroke-width="1.3" marker-end="url(#arrow)"${dash}/>`,
      text(
        from === to ? from + 44 : (from + to) / 2,
        y - 6,
        m.label,
        `text-anchor="${from === to ? 'start' : 'middle'}"`,
      ),
    );
    y += from === to ? 44 : 34;
  }
  const width = 48 + gap * participants.length;
  const body = participants.flatMap((p) => [
    `<path d="M${at(p)} 56V${y}" stroke="#b7c6c2" stroke-dasharray="4 4"/>`,
    `<rect x="${at(p) - gap / 2 + 10}" y="20" width="${gap - 20}" height="36" rx="8" fill="#ffffff" stroke="${INK}" stroke-width="1.4"/>`,
    text(at(p), 43, p, 'text-anchor="middle" font-weight="600"'),
  ]);
  const entry = participants[1] ?? participants[0] ?? '';
  notes.forEach((note, i) => {
    const size = Math.round(note.length * CHAR) + 20;
    const x = Math.max(8, Math.min(width - size - 8, at(entry) - size / 2));
    body.push(
      `<rect x="${x}" y="${notesTop + i * 24 - 14}" width="${size}" height="20" rx="4" fill="#fdf6d8" stroke="#d9c66a"/>`,
      text(x + 10, notesTop + i * 24, note),
    );
  });
  return document(width, y + 16, title, [...body, ...rows]);
}

export const toSvg = (picture: Picture, title: string): string =>
  picture.kind === 'graph' ? graphSvg(picture, title) : sequenceSvg(picture, title);
