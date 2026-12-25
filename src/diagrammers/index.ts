import { modelHash, sortBy, type ArchModel, type Backend, type Diagram, type DiagramType } from '../core/index.js';
import { dependencyGraphs, nestMap } from './arch.js';
import { architectureMap } from './architecture.js';
import { erDiagrams } from './er.js';
import { flowDiagrams } from './flow.js';

export { driftDiagram } from './drift.js';
export { EXTENSION } from './graph.js';
export { toSvg } from './svg/index.js';

/** Marks files archplumb may overwrite or delete. */
export const HEADER = /^(%%|#|\/\/) archplumb /;

const COMMENT = { mmd: '%%', d2: '#', dot: '//' } as const;

export interface DrawOptions {
  types?: DiagramType[];
  backend?: Backend;
  cycles?: string[][];
}

export function draw(model: ArchModel, options: DrawOptions = {}): Diagram[] {
  const { types = ['arch', 'deps', 'er', 'flow'], backend = 'mermaid', cycles = [] } = options;
  const stamp = `archplumb model=${modelHash(model)} - do not edit`;
  const diagrams = [
    ...(types.includes('arch') ? [...architectureMap(model, cycles, backend), ...nestMap(model, cycles, backend)] : []),
    ...(types.includes('deps') ? dependencyGraphs(model, backend) : []),
    ...(types.includes('er') ? erDiagrams(model, backend) : []),
    // Sequence diagrams exist only in Mermaid.
    ...(types.includes('flow') ? flowDiagrams(model) : []),
  ];
  return sortBy(diagrams, (d) => d.path).map((d) => {
    const extension = d.path.slice(d.path.lastIndexOf('.') + 1) as keyof typeof COMMENT;
    return { ...d, content: `${COMMENT[extension]} ${stamp}\n${d.content}\n` };
  });
}
