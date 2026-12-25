import { describe, expect, it } from 'vitest';
import { findCycles } from '../../analyzers/graph/index.js';
import { loadConfig } from '../../core/index.js';
import { extract } from '../../extractors/index.js';

/** Dogfood: the tool checks this repository's own layering. */
const LAYER: Record<string, number> = {
  '(root)': 4,
  cli: 3,
  integrations: 2,
  extractors: 1,
  analyzers: 1,
  diagrammers: 1,
  // Reports embed pictures, so they sit just above the renderer.
  reporters: 1.5,
  core: 0,
};

describe('module boundaries', () => {
  const model = extract(loadConfig('.'));

  it('only depends downwards', () => {
    const upward = model.dependencies.filter((d) => (LAYER[d.from] ?? -1) <= (LAYER[d.to] ?? Infinity));
    expect(upward).toEqual([]);
  });

  it('has no cycles', () => {
    expect(findCycles(model.dependencies)).toEqual([]);
  });
});
