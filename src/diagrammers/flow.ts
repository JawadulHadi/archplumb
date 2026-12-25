/** One sequence diagram per endpoint (Mermaid and SVG). */
import { slug, type ArchModel, type Diagram, type Endpoint, type SequencePicture } from '../core/index.js';
import { label, nodeId } from './text.js';

const stagesOf = (endpoint: Endpoint): string[] =>
  (
    [
      ['Middleware', endpoint.middleware],
      ['Guards', endpoint.guards],
      ['Interceptors', endpoint.interceptors],
      ['Pipes', endpoint.pipes],
    ] as const
  )
    .filter(([, names]) => names.length)
    .map(([stage, names]) => `${stage}: ${names.join(', ')}`);

function picture(endpoint: Endpoint): SequencePicture {
  const entry = endpoint.controller;
  return {
    kind: 'sequence',
    participants: [...new Set(['Client', entry, ...endpoint.steps.flatMap((s) => [s.from, s.to])])],
    messages: [
      { from: 'Client', to: entry, label: `${endpoint.method} ${endpoint.path}`, kind: 'call' },
      ...endpoint.steps.map(
        (s) => ({ from: s.from, to: s.to, label: s.label, kind: s.kind === 'async' ? 'async' : 'call' }) as const,
      ),
      { from: entry, to: 'Client', label: 'response', kind: 'return' },
    ],
    notes: stagesOf(endpoint),
  };
}

function sequence(endpoint: Endpoint): Diagram {
  const lines = ['sequenceDiagram', '  actor Client'];
  const declared = new Set<string>();
  const participant = (name: string): string => {
    const id = `p_${nodeId(name)}`;
    if (!declared.has(id)) {
      declared.add(id);
      lines.push(`  participant ${id} as ${label(name)}`);
    }
    return id;
  };
  const entry = participant(endpoint.controller);
  const { steps } = endpoint;
  for (const s of steps) {
    participant(s.from);
    participant(s.to);
  }
  lines.push(`  Client->>${entry}: ${label(`${endpoint.method} ${endpoint.path}`)}`);
  for (const stage of stagesOf(endpoint)) lines.push(`  Note over ${entry}: ${label(stage)}`);
  for (const s of steps) {
    const arrow = s.kind === 'async' ? '-)' : '->>';
    lines.push(`  ${participant(s.from)}${arrow}${participant(s.to)}: ${label(s.label)}`);
  }
  lines.push(`  ${entry}-->>Client: response`);
  return {
    type: 'flow',
    title: endpoint.id,
    path: `flows/${slug(`${endpoint.method.toLowerCase()} ${endpoint.path}${endpoint.id.match(/ #\d+$/)?.[0] ?? ''}`)}.mmd`,
    content: lines.join('\n'),
    picture: picture(endpoint),
    notes: [],
  };
}

export const flowDiagrams = (model: ArchModel): Diagram[] => model.endpoints.map(sequence);
